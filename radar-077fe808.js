/* RADAR: COLORS
   Each list pairs a radar number with a color. Numbers in between get a blend of the two colors around them.
   tools/build_storms.py reads RAIN, WIND and CC from here, so keep their names and their shape. */

'use strict';

/* ---------- The official colors ---------- */

/* NOAA's own colors for reflectivity. The one change: green turns straight to yellow at 40, where light becomes moderate. NOAA fades between them, which looks muddy up close. */
const RAIN = [
  [0, '#6f82b0'],
  [5, '#4a62a8'],
  [10, '#5fa0cf'],
  [15, '#56c9a8'],
  [20, '#36d63f'],
  [25, '#10c414'],
  [30, '#0d9a14'],
  [35, '#0b7412'],
  [39.9, '#0a560f'],
  [40, '#ffe600'],
  [45, '#f2bd1c'],
  [49.9, '#ff9d00'],
  [50, '#fb0000'],
  [55, '#c40808'],
  [59.9, '#960000'],
  [60, '#ffffff'],
  [64, '#e07cf5'],
  [69.9, '#ff7dff'],
  [70, '#a000ff'],
  [75, '#6500c8']
];

/* Precipitation Depiction: one set of colors for each type, pale for light and strong for heavy. */
const WET = [
  [0, '#c9f2c4'],
  [5, '#b4ecae'],
  [15, '#6fdc6c'],
  [25, '#22b52c'],
  [39.9, '#0a5f14'],
  [40, '#ffe600'],
  [49.9, '#ff9d00'],
  [50, '#fb0000'],
  [60, '#960000'],
  [75, '#5e0000']
];

/* Snow, pale for light and dark blue for heavy. */
const SNOW = [
  [0, '#e6f2ff'],
  [5, '#d3e8ff'],
  [15, '#94c5ff'],
  [25, '#4d95ff'],
  [35, '#2160e6'],
  [45, '#2a2fb8'],
  [60, '#2b1580'],
  [75, '#2b1580']
];

/* Hail, in pinks. */
const HAIL = [
  [0, '#ffd0f7'],
  [30, '#ff9bee'],
  [50, '#ff3fdc'],
  [65, '#b800a8'],
  [75, '#7d0078']
];

/* Velocity, in miles an hour. Minus is wind coming toward the radar (green), plus is wind going away (red). */
const WIND = [
  [-140, '#f0a6ff'],
  [-110, '#8a1fc0'],
  [-90, '#1b2fd0'],
  [-70, '#25c4f0'],
  [-55, '#c9fbf3'],
  [-40, '#3dff3d'],
  [-20, '#00b400'],
  [-4, '#0b5a10'],
  [-1, '#6f7a70'],
  [1, '#7d6e70'],
  [4, '#6a0a0a'],
  [20, '#c00000'],
  [40, '#ff2a2a'],
  [55, '#ffb3cf'],
  [70, '#ffe08a'],
  [90, '#ff8a2a'],
  [110, '#b0480c'],
  [140, '#5a2408']
];

/* Correlation Coefficient: how alike everything in the air is. Rain is close to 1. Debris is much lower. */
const CC = [
  [0.2, '#7a7f8c'],
  [0.5, '#2a2f9e'],
  [0.7, '#3f6fe0'],
  [0.799, '#53c7f0'],
  [0.8, '#1fae4a'],
  [0.88, '#b7e02a'],
  [0.93, '#ffe000'],
  [0.969, '#ff9a1a'],
  [0.97, '#d8381e'],
  [0.99, '#a01020'],
  [1.02, '#7a0c2c'],
  [1.05, '#5e0a3a']
];

/* Rain total, in inches. */
const TOTAL = [
  [0.1, '#8d949c'],
  [0.5, '#5c8f96'],
  [1, '#00e5f0'],
  [1.5, '#00b4a8'],
  [2, '#10e010'],
  [3, '#1a8a1a'],
  [4, '#e41ae4'],
  [5, '#8a1f7a'],
  [6, '#2a2aff'],
  [7, '#ffee00'],
  [9, '#ff9a00'],
  [11, '#ff1a00'],
  [13, '#a80000'],
  [15, '#ffd9d9']
];

/* ---------- Color tools ---------- */

/* Splits "#ff8000" into its red, green and blue: 255, 128, 0. */
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));

/* Gives back a function that turns any number into a color from one of the lists above. */
function ramp(stops) {
  const S = stops.map(([v, c]) => [v, hex(c)]);
  return v => {
    if (v < S[0][0]) return null;
    let i = 1;
    while (i < S.length && v > S[i][0]) {
      i++;
    }
    if (i === S.length) return S.at(-1)[1];
    const [a, A] = S[i - 1];
    const [b, B] = S[i];
    const t = (v - a) / (b - a);
    return A.map((x, k) => Math.round(x + (B[k] - x) * t));
  };
}

/* The same colors as a bar, for the key. */
const colorBar = (stops, lo, hi) =>
  `linear-gradient(90deg, ${stops
    .filter(s => s[0] >= lo && s[0] <= hi)
    .map(([v, c]) => `${c} ${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`)
    .join(', ')})`;

/* What sweep.js needs for each view: the colors, the lowest and highest number they cover, and the lowest number worth showing. */
const PAINT = {
  rain: [[RAIN], 0, 80, 5],
  type: [[WET, SNOW, HAIL], 0, 80, 5],
  wind: [[WIND], -140, 140],
  srv: [[WIND], -140, 140],
  cc: [[CC], 0.2, 1.06, 0.2],
  total: [[TOTAL], 0.1, 15, 0.1]
};

/* Color lists that are ready for drawing, kept so they're only made once. */
const INKS = {};

/* RADAR: THE VIEWS
   Everything about each button: its name, the words that explain it, its colors and which radar file it needs.
   To change what the radar page says, this is the file.
   Uses: colors.js (RAIN, WET, SNOW, HAIL, WIND, CC, TOTAL). */

'use strict';

/* The Weather Service's online weather school. */
const JET = 'https://www.noaa.gov/jetstream/';

/* A quote with its web address and who said it. */
const said = (q, u, who) => ({ q, u, who });

/* name is the title, pro is the small line under it, prod is the radar file, and scale is the color key. */
const VIEWS = {
  rain: {
    name: 'Reflectivity',
    learn: 'r-what',
    short: 'Reflectivity',
    pro: 'How hard it\u2019s falling',
    prod: 'N0B',
    scale: [
      RAIN,
      0,
      75,
      [
        [10, 'Very light'],
        [30, 'Light'],
        [43, 'Moderate', 1],
        [55.5, 'Heavy'],
        [75, 'Extreme']
      ]
    ],
    says: [
      said(
        'Generally speaking, the higher the reflectivity, the heavier the precipitation. However, this is not always the case, and care must be taken not to discount lower reflectivity values in certain circumstances.',
        JET + 'reflectivity'
      )
    ],
    more: 'Heavy can mean heavy rain or some hail.'
  },
  type: {
    name: 'Precipitation Depiction',
    learn: 'r-views',
    short: 'Precip type',
    pro: 'Is it rain, snow or hail?',
    prod: 'N0B',
    site: true,
    kinds: [
      ['Rain', WET],
      ['Snow', SNOW],
      ['Hail', HAIL]
    ],
    says: [
      said(
        'First, it uses thresholds of surface temperature and wet-bulb temperature to determine the label of \u201csnow\u201d.',
        'https://vlab.noaa.gov/web/wdtd/-/surface-precipitation-type-spt-',
        'the National Weather Service\u2019s training page on this type map'
      )
    ],
    more: 'The shape and strength come from this one radar. NOAA picks between rain and snow from the temperature near the ground. Seeing snow here doesn\u2019t mean it\u2019s snowing at your house, because it can dry up on the way down. NOAA has no type for sleet or freezing rain, so ice can look like rain or snow here.'
  },
  wind: {
    name: 'Velocity',
    learn: 'r-velocity',
    short: 'Velocity',
    pro: 'Wind toward and away from the radar',
    prod: 'N0G',
    site: true,
    scale: [
      WIND,
      -100,
      100,
      [
        [-100, '100 mph toward'],
        [0, '0'],
        [100, '100 mph away']
      ]
    ],
    says: [
      said(
        'By convention, green colors indicate winds blowing toward the radar and velocity values are negative. Red colors indicate winds blowing away from the radar and velocity values are positive.',
        JET + 'velocity'
      ),
      said(
        'The very bright inbound/outbound couplet is a common feature indicative of a possible tornado. We say \u201cpossible\u201d because the radar doesn\u2019t actually detect tornadoes.',
        JET + 'velocity'
      )
    ],
    more: 'Purple spots are places where this radar can\u2019t tell the speed.'
  },
  srv: {
    name: 'Storm Relative Velocity',
    learn: 'r-srv',
    short: 'SRV',
    pro: 'Wind, minus the storm\u2019s movement',
    prod: 'N0G',
    site: true,
    scale: [
      WIND,
      -100,
      100,
      [
        [-100, '100 mph toward'],
        [0, '0'],
        [100, '100 mph away']
      ]
    ],
    says: [
      said(
        'The storm relative velocity product subtracts out the fast storm motion and shows the winds relative to the storm.',
        JET + 'velocity'
      ),
      said(
        'The very bright inbound/outbound couplet is a common feature indicative of a possible tornado. We say \u201cpossible\u201d because the radar doesn\u2019t actually detect tornadoes.',
        JET + 'velocity'
      )
    ],
    more: 'Purple spots are places where this radar can\u2019t tell the speed.'
  },
  cc: {
    name: 'CC',
    learn: 'r-cc',
    short: 'CC',
    pro: 'How alike the shapes are',
    prod: 'N0C',
    site: true,
    scale: [
      CC,
      0.5,
      1.05,
      [
        [0.5, 'Mixed shapes'],
        [0.8, '0.80'],
        [0.97, '0.97', 1],
        [1.05, 'Alike']
      ]
    ],
    says: [
      said(
        'Essentially, Correlation Coefficient shows how similar the targets are that are being sampled.',
        JET + 'dual-polarization'
      ),
      said(
        'This drop in CC must be co-located with a strong velocity couplet in order to be classified as a tornado debris signature. If they are not co-located, then a tornado cannot be confirmed.',
        JET + 'dual-polarization'
      ),
      said(
        'While CC can be used to confirm a tornado, it does not predict tornadoes before they occur.',
        JET + 'dual-polarization'
      )
    ],
    more: 'High is all rain or all snow. Hail and rain mixed with snow are lower. Birds, bugs and smoke are the lowest. It only shows here where there\u2019s rain on the radar.'
  },
  total: {
    name: 'Rain totals',
    learn: 'r-views',
    short: 'Totals',
    pro: 'Estimated inches so far',
    prod: 'DTA',
    site: true,
    still: true,
    scale: [
      TOTAL,
      0.1,
      15,
      [
        [0.1, '0.1 in.'],
        [2, '2', 1],
        [4, '4'],
        [6, '6'],
        [9, '9'],
        [12, '12', 1],
        [15, '15 in.']
      ]
    ],
    says: [
      said(
        'The storm total accumulation estimation product shows the amount of precipitation that has fallen since the radar was last reset (the radar precipitation estimation products automatically reset after 1 continuous hour of no precipitation echoes being detected).',
        JET + 'precipitation'
      )
    ],
    more: 'It\u2019s an estimate, so a rain gauge can read more or less.'
  }
};

/* RADAR: WHAT'S ON SCREEN
   The numbers the page works with, and what it's showing right now.
   Uses: shared/settings.js (SITES), views.js (VIEWS), old-storms.js (past). */

'use strict';

/* How many pictures are in the loop. */
const STEPS = 9;

/* The most pictures any loop can have. */
const MOST = 24;

/* Time between pictures: seven and a half minutes. */
const GAP = 7.5 * 6e4;

/* Radar files use meters a second. Multiply by this for miles an hour. */
const MPH = 2.23694;

/* A picture older than 15 minutes gets called old. */
const OLD = 15 * 6e4;

/* ---------- What is on screen ---------- */

/* Which view is on: a name from VIEWS. */
let view = 'rain';

/* Which radar is on: one of SITES. */
let site = SITES[0];

/* True if the reader picked the radar. False if we picked the closest one. */
let pickedSite = false;

/* In Reflectivity, true means one radar and false means every radar blended. */
let close = false;

/* True if they asked for every radar blended. */
let pickedAll = false;

/* The pictures in the loop, oldest first. */
let frames = [];

/* Which one is on screen. */
let shown = 0;

/* Running while the loop plays. */
let timer = 0;

/* Goes up with every new choice. A slow download checks it, so old pictures never land on a new choice. */
let turn = 0;

/* Is one radar on? If not, it's every radar blended. */
const single = () => past || VIEWS[view].site || (view === 'rain' && close);

/* RADAR: READING THE FILES (advanced)
   A Weather Service Level III radar file is squeezed with bzip2, then holds one row of numbers for each direction the radar pointed.
   This unpacks it and reads the rows. Leave this file for last. */

/* Unpacks a bzip2 file. This follows the bzip2 format step by step, so there is no reason to change it. */
function bunzip(src) {
  let pos = 0;
  let buf = 0;
  let n = 0;
  const out = [];
  const bits = k => {
    let v = 0;
    while (k > 0) {
      if (!n) {
        buf = src[pos++];
        n = 8;
      }
      const t = Math.min(k, n);
      v = v * (1 << t) + ((buf >> (n - t)) & ((1 << t) - 1));
      n -= t;
      k -= t;
    }
    return v;
  };
  if (bits(16) !== 0x425a) throw new Error('not bzip2');
  bits(8);
  const max = (bits(8) - 48) * 1e5;
  for (;;) {
    const a = bits(24);
    const b = bits(24);
    if (a === 0x177245) break;
    if (a !== 0x314159 || b !== 0x265359) throw new Error('bad block');
    bits(32);
    bits(1);
    const orig = bits(24);
    const used = bits(16);
    const syms = [];
    for (let i = 0; i < 16; i++) {
      if (used & (32768 >> i)) {
        const m = bits(16);
        for (let j = 0; j < 16; j++) {
          if (m & (32768 >> j)) {
            syms.push(i * 16 + j);
          }
        }
      }
    }
    const groups = bits(3);
    const nsel = bits(15);
    const mtf = [...Array(groups).keys()];
    const sel = [];
    for (let i = 0; i < nsel; i++) {
      let j = 0;
      while (bits(1)) {
        j++;
      }
      const v = mtf.splice(j, 1)[0];
      mtf.unshift(v);
      sel.push(v);
    }
    const A = syms.length + 2;
    const tabs = [];
    for (let g = 0; g < groups; g++) {
      let len = bits(5);
      const L = [];
      for (let i = 0; i < A; i++) {
        while (bits(1)) {
          len += bits(1) ? -1 : 1;
        }
        L.push(len);
      }
      const lim = [];
      const base = [];
      const perm = [];
      let code = 0;
      for (let l = 1; l <= 20; l++) {
        base[l] = perm.length - code;
        for (let i = 0; i < A; i++) {
          if (L[i] === l) {
            perm.push(i);
            code++;
          }
        }
        lim[l] = code;
        code <<= 1;
      }
      tabs.push({ lim, base, perm });
    }
    const tt = new Uint32Array(max);
    const list = syms.slice();
    const cnt = new Uint32Array(257);
    let c = 0;
    let run = 0;
    let inc = 1;
    let gi = -1;
    let left = 0;
    let T;
    for (;;) {
      if (!left) {
        T = tabs[sel[++gi]];
        left = 50;
      }
      left--;
      let l = 1;
      let v = bits(1);
      while (v >= T.lim[l]) {
        v = v * 2 + bits(1);
        l++;
        if (l > 20) throw new Error('bad code');
      }
      const s = T.perm[T.base[l] + v];
      if (s <= 1) {
        run += inc << s;
        inc <<= 1;
        continue;
      }
      if (run) {
        cnt[list[0] + 1] += run;
        tt.fill(list[0], c, (c += run));
        run = 0;
        inc = 1;
      }
      if (s === A - 1) break;
      const v2 = list.splice(s - 1, 1)[0];
      list.unshift(v2);
      cnt[v2 + 1]++;
      tt[c++] = v2;
    }
    for (let i = 1; i < 257; i++) {
      cnt[i] += cnt[i - 1];
    }
    for (let i = 0; i < c; i++) {
      tt[cnt[tt[i] & 255]++] |= i << 8;
    }
    let p = tt[orig] >>> 8;
    let same = 0;
    let prev = -1;
    for (let i = 0; i < c; i++) {
      p = tt[p];
      const ch = p & 255;
      p >>>= 8;
      if (same === 4) {
        for (let k = 0; k < ch; k++) {
          out.push(prev);
        }
        same = 0;
        prev = -1;
      } else {
        out.push(ch);
        same = ch === prev ? same + 1 : 1;
        prev = ch;
      }
    }
  }
  return Uint8Array.from(out);
}
/* Reads one radar file: when it was made, its angles, and the numbers along each one. */
function readRadar(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let h = 0;
  while (h < 80 && !([153, 154, 161, 172].includes(v.getInt16(h)) && v.getInt16(h + 18) === -1)) {
    h++;
  }
  if (h >= 80) throw new Error('no header');
  const p = h + 18;
  const hw = i => p + (i - 10) * 2;
  const code = v.getInt16(h);
  const lat = v.getInt32(hw(11)) / 1000;
  const lon = v.getInt32(hw(13)) / 1000;
  const scan = new Date((v.getUint16(hw(21)) - 1) * 864e5 + v.getUint32(hw(22)) * 1000);
  const f = i => v.getFloat32(hw(i));
  const value =
    code === 161
      ? x => (x - f(33)) / f(31)
      : code === 172
      ? x => (x - f(33)) / f(31) / 100
      : x => (v.getInt16(hw(31)) + (x - 2) * v.getInt16(hw(32))) / 10;
  /* A rain total also says when its count began. */
  const since =
    code === 172 ? new Date((v.getUint16(hw(27)) - 1) * 864e5 + v.getUint16(hw(28)) * 6e4) : null;
  let d = bytes.subarray(h + 120);
  if (d[0] === 66 && d[1] === 90) {
    d = bunzip(d);
  }
  const s = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let q = 16;
  if (s.getInt16(q) !== 16) throw new Error('packet ' + s.getInt16(q));
  const bins = s.getInt16(q + 4);
  const n = s.getInt16(q + 12);
  const rays = [];
  q += 14;
  for (let i = 0; i < n; i++) {
    const len = s.getInt16(q);
    rays.push({
      a: s.getInt16(q + 2) / 10,
      w: s.getInt16(q + 4) / 10,
      d: d.subarray(q + 6, q + 6 + len)
    });
    q += 6 + len;
  }
  return { code, lat, lon, scan, since, value, bins, rays, km: 0.25 };
}
/* How the storms near a radar are moving, from the front of its storm relative velocity file: miles an hour, and the direction they come from. */
function stormMotion(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let h = 0;
  while (h < 80 && !(v.getInt16(h) === 56 && v.getInt16(h + 18) === -1)) {
    h++;
  }
  if (h >= 80) throw new Error('no storm motion');
  const hw = i => v.getInt16(h + 18 + (i - 10) * 2);
  const mph = (hw(51) / 10) * 1.15078;
  const from = hw(52) / 10;
  if (!(mph >= 0 && mph < 150 && from >= 0 && from <= 360)) throw new Error('odd storm motion');
  return { mph, from };
}

/* RADAR: DRAWING ONE RADAR'S READINGS (advanced)
   Draws one radar's own readings straight onto the map. Each reading is a small wedge: a quarter mile or less deep, and half a degree wide.
   The graphics card works out which reading is under every dot of the screen, so the picture stays sharp however far you zoom in.
   Sweep.use(picture) shows one. A picture is { s: radar, r: file from readRadar, ramp, ... }, made in pictures.js.
   SWEEP_V and SWEEP_F are programs for the graphics card, in a language called GLSL. Leave this file for last.
   Uses: shared/geometry.js (rad), colors.js (ramp), files.js (mercatorY). */
'use strict';
/* How far out to draw, in kilometers. */
const SWEEP_KM = 230; /* 143 miles. Past this the beam is too high to tell you much. */
/* a: where a point is on the map. b: how many kilometers east and north of the radar it is. Both are worked out in sweepMesh. */
const SWEEP_V =
  'attribute vec2 a, b; uniform mat4 m; varying vec2 d, e; void main() { d = a; e = b; gl_Position = m * vec4(a, 0., 1.); }';
/* reading() looks up the number at an angle and distance. ink() turns it into a color. */
const SWEEP_F = `precision highp float;
varying vec2 d, e;
uniform sampler2D aim, data, ramp, aim2, data2, kind;
uniform vec2 size, size2, scale, scale2, storm;
uniform vec4 kindAt;
uniform float dot_, floor_, odd, masked, kinds;
float reading(sampler2D aim_, sampler2D data_, vec2 n, vec2 at) {
  float bin = floor(at.y * 4.); vec4 q = floor(texture2D(aim_, vec2((floor(at.x * 10.) + .5) / 3600., .5)) * 255. + .5);
  if (q.a < 128. || bin >= n.x) return 0.;
  return floor(texture2D(data_, vec2((bin + .5) / n.x, (q.r + q.g * 256. + .5) / n.y)).r * 255. + .5);
}
vec4 ink(vec2 q) {
  vec2 at = vec2(mod(degrees(atan(q.x, q.y)) + 360., 360.), length(q)); if (at.y >= ${SWEEP_KM}.) return vec4(0.);
  float v = reading(aim, data, size, at); if (v < 1.) return vec4(0.);
  if (v < 2.) return odd > .5 ? vec4(.29, .149, .384, 1.) : vec4(0.);
  if (masked > .5) { float w = reading(aim2, data2, size2, at); if (w < 2. || w * scale2.x + scale2.y < 15.) return vec4(0.); }
  float x = v * scale.x + scale.y + storm.x * cos(radians(at.x - storm.y)), row = 0.; if (x < floor_) return vec4(0.);
  if (kinds > .5) { row = floor(texture2D(kind, kindAt.xy + d * kindAt.zw).r * 255. + .5) - 1.; if (row < 0.) return vec4(0.); }
  return vec4(texture2D(ramp, vec2(clamp(x, 0., 1.), (row + .5) / 3.)).rgb, 1.);
}
/* Four looks inside every dot of the screen keep the edges of the wedges smooth. */
void main() {
  vec4 c = ink(e + dot_ * vec2(-.125, -.375)) + ink(e + dot_ * vec2(.375, -.125)) + ink(e + dot_ * vec2(.125, .375)) + ink(e + dot_ * vec2(-.375, .125));
  gl_FragColor = c / 4.;
}`;
/* The layer itself. MapLibre calls onAdd once and render every time the map moves. */
const Sweep = {
  id: 'sweep',
  type: 'custom',
  renderingMode: '2d',
  now: null,
  ok: false,
  kept: new Map(),
  onAdd(m, gl) {
    this.map = m;
    this.gl = gl;
    this.kept.clear();
    const part = (t, src) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    };
    const p = (this.p = gl.createProgram());
    gl.attachShader(p, part(gl.VERTEX_SHADER, SWEEP_V));
    gl.attachShader(p, part(gl.FRAGMENT_SHADER, SWEEP_F));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p) || 'program');
    this.u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name;
      this.u[n] = gl.getUniformLocation(p, n);
    }
    this.a = gl.getAttribLocation(p, 'a');
    this.b = gl.getAttribLocation(p, 'b');
    this.box = gl.createBuffer();
    this.order = gl.createBuffer();
    this.at = null;
    this.ok = true;
  },
  use(pic) {
    this.now = pic;
    this.map?.triggerRepaint();
  },
  /* Forgets the pictures it was holding for the last view. */
  clear() {
    const gl = this.gl;
    this.now = null;
    for (const t of this.kept.values()) {
      gl.deleteTexture(t);
    }
    this.kept.clear();
    this.map?.triggerRepaint();
  },
  tex(unit, src, w, h, kind) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    let t = this.kept.get(src);
    if (t) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      return;
    }
    this.kept.set(src, (t = gl.createTexture()));
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl[kind], w, h, 0, gl[kind], gl.UNSIGNED_BYTE, src);
    for (const [k, v] of [
      ['MIN_FILTER', 'NEAREST'],
      ['MAG_FILTER', 'NEAREST'],
      ['WRAP_S', 'CLAMP_TO_EDGE'],
      ['WRAP_T', 'CLAMP_TO_EDGE']
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
    }
  },
  render(gl, args) {
    const f = this.now;
    if (!f) return;
    const u = this.u;
    const lat = f.s.c[1] * rad;
    const X = (f.s.c[0] + 180) / 360;
    const y1 = mercatorY(f.s.c[1]);
    const Y = 0.5 - y1 / (2 * Math.PI);
    const M = args.defaultProjectionData.mainMatrix;
    /* Everything is measured from the radar itself. Measured from the edge of the world, the numbers would be too long for a graphics card to keep exact. */
    const m = Array.from(M);
    for (let i = 0; i < 4; i++) {
      m[12 + i] = M[i] * X + M[4 + i] * Y + M[12 + i];
    }
    gl.useProgram(this.p);
    gl.uniformMatrix4fv(u.m, false, new Float32Array(m));
    const a = f.r.table;
    const b = f.mask?.table;
    this.tex(0, a.aim, 3600, 1, 'RGBA');
    this.tex(1, a.data, a.w, a.h, 'LUMINANCE');
    this.tex(2, f.ramp, RAMP_W, 3, 'RGBA');
    this.tex(3, (b || a).aim, 3600, 1, 'RGBA');
    this.tex(4, (b || a).data, (b || a).w, (b || a).h, 'LUMINANCE');
    if (f.kind) {
      this.tex(5, f.kind.px, f.kind.w, f.kind.h, 'LUMINANCE');
    }
    ['aim', 'data', 'ramp', 'aim2', 'data2', 'kind'].forEach((n, i) =>
      gl.uniform1i(u[n], n === 'kind' && !f.kind ? 1 : i)
    );
    gl.uniform2f(u.size, a.w, a.h);
    gl.uniform2f(u.size2, (b || a).w, (b || a).h);
    gl.uniform2f(u.scale, ...f.scale);
    gl.uniform2f(u.scale2, ...(f.maskScale || [1, 0]));
    gl.uniform2f(u.storm, ...(f.storm || [0, 0]));
    gl.uniform1f(
      u.dot_,
      (40075 * Math.cos(lat)) /
        (512 * 2 ** this.map.getZoom() * (this.map.getPixelRatio?.() || devicePixelRatio))
    );
    gl.uniform1f(u.floor_, f.floor ?? -9);
    gl.uniform1f(u.odd, f.odd ? 1 : 0);
    gl.uniform1f(u.masked, b ? 1 : 0);
    gl.uniform1f(u.kinds, f.kind ? 1 : 0);
    if (f.kind) {
      const [w, s, e, n] = f.kind.box;
      const kx = 360 / (e - w);
      const ky = (2 * Math.PI) / (mercatorY(n) - mercatorY(s));
      gl.uniform4f(
        u.kindAt,
        (f.s.c[0] - w) / (e - w),
        (mercatorY(n) - y1) / (mercatorY(n) - mercatorY(s)),
        kx,
        ky
      );
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.box);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.order);
    if (this.at !== f.s) {
      const { points, order } = sweepMesh(f.s.c);
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
      this.many = order.length;
      this.at = f.s;
    }
    gl.enableVertexAttribArray(this.a);
    gl.vertexAttribPointer(this.a, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(this.b);
    gl.vertexAttribPointer(this.b, 2, gl.FLOAT, false, 16, 8);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, this.many, gl.UNSIGNED_SHORT, 0);
  }
};
/* A net of 49 by 49 points around the radar. Each knows how far east and north of the radar it is, following the curve of the earth.
   JavaScript does this math because it keeps twice as many digits as a graphics card. Between points the error is about a yard. */
function sweepMesh([lon, lat]) {
  const N = 48;
  const half = (SWEEP_KM / 40075 / Math.cos(lat * rad)) * 1.06;
  const y1 = mercatorY(lat);
  const s1 = Math.sin(lat * rad);
  const c1 = Math.cos(lat * rad);
  const points = new Float32Array((N + 1) ** 2 * 4);
  const order = new Uint16Array(N * N * 6);
  let n = 0;
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = ((i / N) * 2 - 1) * half;
      const y = ((j / N) * 2 - 1) * half;
      const dl = x * 2 * Math.PI;
      const la = 2 * Math.atan(Math.exp(y1 - y * 2 * Math.PI)) - Math.PI / 2;
      const s2 = Math.sin(la);
      const c2 = Math.cos(la);
      const east = Math.sin(dl) * c2;
      const north = c1 * s2 - s1 * c2 * Math.cos(dl);
      const h = Math.hypot(east, north);
      const km = 6371 * Math.atan2(h, s1 * s2 + c1 * c2 * Math.cos(dl));
      const k = h ? km / h : 6371;
      points.set([x, y, east * k, north * k], (j * (N + 1) + i) * 4);
    }
  }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + N + 1;
      order.set([a, a + 1, b, b, a + 1, b + 1], n);
      n += 6;
    }
  }
  return { points, order };
}
/* The rows of one file, side by side, and a list that says which row covers each tenth of a degree. */
function sweepTable(r) {
  const w = Math.min(r.bins, SWEEP_KM * 4);
  const h = r.rays.length;
  const data = new Uint8Array(w * h);
  const aim = new Uint8Array(3600 * 4);
  r.rays.forEach((y, i) => {
    data.set(y.d.subarray(0, w), i * w);
    const a = Math.round(y.a * 10);
    const n = Math.round(y.w * 10) || 10;
    for (let k = 0; k <= n; k++) {
      const j = ((a + k) % 3600) * 4;
      aim[j] = i & 255;
      aim[j + 1] = i >> 8;
      aim[j + 3] = 255;
    }
  });
  return { w, h, data, aim };
}
/* Up to three color scales in one small picture: one row each. Lowest value on the left. */
const RAMP_W = 1024;
/* Writes the color scales into a tiny picture the graphics card can look colors up in. */
function rampRows(scales, lo, hi) {
  const px = new Uint8Array(RAMP_W * 3 * 4);
  const inks = scales.map(ramp);
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < RAMP_W; i++) {
      const c = (inks[k] || inks[0])(lo + ((hi - lo) * (i + 0.5)) / RAMP_W) || [0, 0, 0];
      const j = (k * RAMP_W + i) * 4;
      px[j] = c[0];
      px[j + 1] = c[1];
      px[j + 2] = c[2];
      px[j + 3] = 255;
    }
  }
  return px;
}

/* RADAR: GETTING THE FILES
   The blended picture comes from NOAA as a finished image. One radar's own readings come as files, which nexrad.js reads.
   Uses: shared/geometry.js (rad), state.js (STEPS, GAP), nexrad.js (readRadar). */

'use strict';

/* Where the blended pictures are. */
const NOAA = l => `https://opengeo.ncep.noaa.gov/geoserver/conus/${l}/ows`;

/* Where each radar's own files are. */
const FILES = 'https://unidata-nexrad-level3.s3.amazonaws.com/';

/* ---------- Downloading ---------- */

/* Files we already have. */
const HOLD = {};

/* Gets something once and keeps it. It holds the last 60, so a page left open all day doesn't fill up. */
const once = (k, f) => {
  const all = Object.keys(HOLD);
  if (!HOLD[k] && all.length > 60) {
    delete HOLD[all[0]];
  }
  return (HOLD[k] ||= f().catch(e => {
    delete HOLD[k];
    throw e;
  }));
};

/* One try at a download. */
const getFile = async u => {
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} from ${u}`);
  return r;
};

/* Phone signal is worst in a storm, so a download that fails gets one more try. */
const download = u =>
  getFile(u).catch(() => new Promise(r => setTimeout(r, 700)).then(() => getFile(u)));

/* ---------- The picture of every radar ---------- */

/* The part of the map the blended picture covers. Phones get a smaller one. */
const BOX = innerWidth <= 800 ? [-90, 29.4, -83.4, 35.9] : [-92.6, 28.2, -80.8, 36.9];

/* How many dots wide it is. */
const WIDE = innerWidth <= 800 ? 800 : 2000;

/* Web maps stretch north and south. This does the same stretch, so the picture lines up. */
const mercatorY = y => Math.log(Math.tan(Math.PI / 4 + (y * rad) / 2));

/* From the middle of the earth to its surface, in meters. */
const R0 = 6378137;

/* How many dots tall a picture has to be so it isn't squashed. */
const high = (b, w) =>
  Math.round((w * (mercatorY(b[3]) - mercatorY(b[1]))) / ((b[2] - b[0]) * rad));

/* The four corners of a box, in the order the map wants them. */
const corners = b => [
  [b[0], b[3]],
  [b[2], b[3]],
  [b[2], b[1]],
  [b[0], b[1]]
];

/* The address of one blended picture. */
const noaaPic = (l, t, b = BOX, wide = WIDE) =>
  `${NOAA(
    l
  )}?service=WMS&version=1.1.1&request=GetMap&layers=${l}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=${wide}&height=${high(
    b,
    wide
  )}&bbox=${[
    b[0] * rad * R0,
    mercatorY(b[1]) * R0,
    b[2] * rad * R0,
    mercatorY(b[3]) * R0
  ]}&time=${t.toISOString()}`;

/* Which times NOAA has pictures for. */
async function noaaTimes(l) {
  const x = await (
    await download(`${NOAA(l)}?service=WMS&version=1.3.0&request=GetCapabilities`)
  ).text();
  const t = /<Dimension[^>]*name="time"[^>]*>([^<]*)/
    .exec(x)?.[1]
    .split(',')
    .map(s => new Date(s.trim()))
    .filter(d => !isNaN(d));
  if (!t?.length) throw new Error('No radar times');
  return t.sort((a, b) => a - b);
}

/* ---------- One radar's own files ---------- */

/* Which files one radar has from the last day. */
async function fileTimes(s, p) {
  const day = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10).replace(/-/g, '_');
  const got = await Promise.all(
    [1, 0].map(async d =>
      [
        ...(
          await (await download(`${FILES}?list-type=2&prefix=${s}_${p}_${day(d)}`)).text()
        ).matchAll(/<Key>([^<]+)/g)
      ].map(m => m[1])
    )
  );
  return got.flat().map(k => {
    const n = k.split('_').slice(2).map(Number);
    return { k, t: new Date(Date.UTC(n[0], n[1] - 1, ...n.slice(2))) };
  });
}

/* The one in a list that is closest to a time. */
const closestTo = (a, t, f = x => x) =>
  a.reduce((x, y) => (Math.abs(f(y) - t) < Math.abs(f(x) - t) ? y : x));

/* Nine pictures over the last hour, newest last. */
function spread(a, f) {
  const last = f(a.at(-1)).getTime();
  const out = [];
  for (let i = STEPS - 1; i >= 0; i--) {
    const x = closestTo(a, last - i * GAP, f);
    if (out.at(-1) !== x) {
      out.push(x);
    }
  }
  return out;
}

/* Downloads one radar file and reads it. */
const readFile = k =>
  once(k, async () => readRadar(new Uint8Array(await (await download(FILES + k)).arrayBuffer())));

/* RADAR: MAKING THE PICTURES
   Works out which files a view needs and turns them into something sweep.js can draw.
   Uses: shared/geometry.js (rad), colors.js (hex, PAINT, INKS), views.js (VIEWS), state.js (MPH, close), nexrad.js
     (stormMotion), sweep.js (sweepTable, rampRows), files.js (FILES, once, download, BOX, high, noaaPic and more),
     old-storms.js (past, pastFrames). */

'use strict';

/* How far one radar sees, in kilometers. */
const reach = 232;

/* The box around one radar. */
const siteBox = s => {
  const dy = reach / 111.2;
  const dx = dy / Math.cos(s.c[1] * rad);
  return [s.c[0] - dx, s.c[1] - dy, s.c[0] + dx, s.c[1] + dy];
};

/* Radar files store small whole numbers. This finds how to turn them back into real ones. */
const line = r => {
  const o = r.value(0);
  return [r.value(1) - o, o];
};

/* Everything sweep.js needs to draw one picture. */
function picture(v, s, r, { move, rain, kind } = {}) {
  const [scales, lo, hi, floor] = PAINT[v];
  const wide = hi - lo;
  const mph = /wind|srv/.test(v) ? MPH : 1;
  const [k, o] = line(r);
  r.table ||= sweepTable(r);
  if (rain) {
    rain.table ||= sweepTable(rain);
  }
  return {
    s,
    r,
    ramp: (INKS[v] ||= rampRows(scales, lo, hi)),
    scale: [(k * mph) / wide, (o * mph - lo) / wide],
    floor: floor === undefined ? undefined : (floor - lo) / wide,
    odd: mph !== 1,
    storm: v === 'srv' ? [move.mph / wide, move.from] : null,
    mask: rain,
    maskScale: rain && line(rain),
    kind
  };
}

/* NOAA's map of what's falling, matched to its seven types by color. If the colors ever change, this stops instead of guessing. */
const KINDS = [
  ['#0450a4', 1],
  ['#6effff', 1],
  ['#ff3232', 1],
  ['#00f900', 1],
  ['#009700', 1],
  ['#c8c8c8', 2],
  ['#960096', 3]
].map(([c, k]) => [...hex(c), k]);

/* Reads NOAA's map of rain, snow and hail around one radar. */
async function kindAt(s, t) {
  const box = siteBox(s);
  const w = 900;
  const h = high(box, w);
  const b = await (await download(noaaPic('conus_pcpn_typ', t, box, w))).blob();
  const i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext(
    '2d',
    { willReadFrequently: true }
  );
  x.drawImage(i, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  const px = new Uint8Array(w * h);
  let seen = 0;
  let odd = 0;
  for (let n = 0; n < px.length; n++) {
    const j = n * 4;
    if (d[j + 3] < 200) continue;
    seen++;
    const k = KINDS.find(
      c => Math.abs(c[0] - d[j]) + Math.abs(c[1] - d[j + 1]) + Math.abs(c[2] - d[j + 2]) < 24
    );
    if (k) {
      px[n] = k[3];
    } else {
      odd++;
    }
  }
  if (odd > 50 && odd > seen * 0.02) throw new Error('New colors on the type map');
  /* Its squares are bigger than the radar's own detail, so each type reaches one square past its edge. */
  for (let pass = 0; pass < 3; pass++) {
    const old = px.slice();
    for (let n = w; n < px.length - w; n++) {
      if (!old[n]) {
        px[n] = old[n - 1] || old[n + 1] || old[n - w] || old[n + w];
      }
    }
  }
  return { px, w, h, box };
}

/* The list of pictures for the loop. Nothing is downloaded until a picture's make() is called. */
async function plan(v, s, b = BOX) {
  if (past) return pastFrames(v);
  if (v === 'rain' && !close)
    return spread(await noaaTimes('conus_bref_qcd'), x => x).map(t => ({
      t,
      box: b,
      make: async () => {
        const u = noaaPic('conus_bref_qcd', t, b);
        await new Promise((ok, no) => {
          const i = new Image();
          i.crossOrigin = 'anonymous';
          i.onload = ok;
          i.onerror = () => no(new Error('No picture'));
          i.src = u;
        });
        return u;
      }
    }));
  const V = VIEWS[v];
  const [fs, rs, ks] = await Promise.all([
    fileTimes(s.id, V.prod),
    v === 'cc' ? fileTimes(s.id, 'N0B') : v === 'srv' ? fileTimes(s.id, 'N0S') : null,
    v === 'type' ? noaaTimes('conus_pcpn_typ') : null
  ]);
  if (!fs.length || (rs && !rs.length)) throw new Error('No radar files');
  return (V.still ? [fs.at(-1)] : spread(fs, x => x.t)).map(f => {
    const o = { t: f.t };
    const partner = rs && closestTo(rs, f.t, x => x.t).k;
    o.make = async () => {
      const [r, rain, move, kind] = await Promise.all([
        readFile(f.k),
        v === 'cc' ? readFile(partner) : null,
        v === 'srv'
          ? once('move' + partner, async () =>
              stormMotion(new Uint8Array(await (await download(FILES + partner)).arrayBuffer()))
            )
          : null,
        ks ? once('kind' + s.id + +f.t, () => kindAt(s, closestTo(ks, f.t))) : null
      ]);
      o.move = move;
      o.since = r.since;
      return picture(v, s, r, { move, rain, kind });
    };
    return o;
  });
}

/* RADAR: OLD STORMS
   radar.html?storm=selma opens a real storm the lessons use. The files are saved in data/storms by tools/build_storms.py.
   The page says "Old storm" the whole time, so nobody takes it for live radar.
   Uses: shared/settings.js (RANK), shared/helpers.js ($, el), shared/geometry.js (rad), shared/time.js
     (formatDate), shared/map.js (map, inView), state.js (site, frames, shown, turn), nexrad.js (readRadar),
     files.js (once, download), pictures.js (picture), loop.js (load, show, stopLoop), radar-map.js (TINTS). */

'use strict';

/* The storms: their name, the words about each view and which picture the lesson is about. */
const PAST = {
  montgomery: {
    name: 'A squall line over Montgomery',
    lesson: 'r-shapes',
    look: 'One long band of storms, from past Auburn down to Troy. Press Play and watch it cross Montgomery.'
  },
  clayton: {
    name: 'A bow echo at Clayton',
    lesson: 'r-shapes',
    look: 'The middle of the line gets pushed out ahead of the rest. Damaging wind hit Clayton as it went by.'
  },
  huntsville: {
    name: 'A hook near Madison',
    lesson: 'r-hook',
    look: 'A small hook curls out of the bottom left of the storm. The Weather Service found that a tornado was on the ground there.'
  },
  hoover: {
    name: 'Training storms over Hoover',
    lesson: 'r-flood',
    look: 'Heavy rain keeps crossing the same places for hours. Press Play and watch how little it moves.'
  },
  tuskegee: {
    name: 'Tuskegee, from the closest radar',
    lesson: 'r-miss',
    look: 'The Maxwell AFB radar was about 11 miles away, so it saw the lowest part of the storm in fine detail.'
  },
  'tuskegee-far': {
    name: 'Tuskegee, from a far radar',
    lesson: 'r-miss',
    look: 'The same storm at almost the same minute, seen from the Birmingham radar, about 84 miles away. The hook is gone.'
  },
  plantersville: {
    name: 'A tornado at night in Plantersville',
    lesson: 'r-srv',
    look: 'Switch between Storm Relative Velocity and CC. The couplet and the drop in CC are in the same spot.'
  },
  selma: {
    name: 'The Selma tornado',
    lesson: 'r-real',
    look: 'Switch between the four views. One spot stands out in all of them.'
  },
  birmingham: {
    name: 'Damaging wind in Birmingham',
    lesson: 'r-wind',
    look: 'The line pushes out over Mountain Brook. On Velocity, the pale colors in that spot are the strongest wind.'
  }
};

/* ---------- Which one is open ---------- */

/* The part of the web address after the question mark. */
const ASKED = new URLSearchParams(location.search);

/* The storm's short name, or nothing on the live page. */
const pastId = PAST[ASKED.get('storm')] ? ASKED.get('storm') : '';

/* The storm itself, or undefined on the live page. Many places check this to see which kind of page it is. */
const past = PAST[pastId];

/* "January 12, 2023" */
const longDate = d => formatDate(d, { month: 'long', day: 'numeric', year: 'numeric' });

/* The address of one of this storm's files. */
const here = f => `data/storms/${pastId}/${f}`;

/* Most storms have one picture the lesson talks about. ?at=later opens one of the others. */
const talked = () => past.d.stills[ASKED.get('at')] || past.d.stills.main;

/* ---------- Its pictures and warnings ---------- */

/* Downloads and reads one of them. */
const pastFile = f =>
  once(f, async () => readRadar(new Uint8Array(await (await download(here(f))).arrayBuffer())));

/* The storm's own pictures, in the same shape as the live ones, so the rest of the page doesn't need to know the difference. */
const pastFrames = v =>
  past.d.frames.map((f, i) => ({
    t: new Date(f.t),
    move: v === 'srv' ? f.move : null,
    make: async () =>
      picture(v, site, await pastFile(`${v === 'srv' ? 'wind' : v}-${i}.bin`), {
        move: f.move,
        rain: v === 'cc' ? await pastFile(`rain-${i}.bin`) : null
      })
  }));

/* The warnings that were out at the minute of the picture on screen. */
function pastWarnings() {
  const t = +frames[shown]?.t;
  const all = past.d.warn.filter(w => +new Date(w.a) <= t && t < +new Date(w.b));
  const shape = w => ({ type: 'Polygon', coordinates: [w.g] });
  const rank = w => RANK.indexOf(w.e);
  map.getSource('warn')?.setData({
    type: 'FeatureCollection',
    features: [...all]
      .sort((a, b) => rank(b) - rank(a))
      .map(w => ({ type: 'Feature', properties: { color: TINTS[w.e] }, geometry: shape(w) }))
  });
  const kinds = [
    ...new Set(
      all
        .filter(w => inView(shape(w)))
        .sort((a, b) => rank(a) - rank(b))
        .map(w => w.e)
    )
  ];
  $('p-warn').replaceChildren(
    ...kinds.map(e => {
      const i = el('i');
      i.style.borderColor = TINTS[e];
      return el(
        'li',
        {},
        i,
        el('span', {}, e, el('span', { className: 'then', textContent: ' at this time' }))
      );
    })
  );
}

/* ---------- On the map ---------- */

/* Is the white circle showing? */
let ringOn = false;

/* The circle's layer on the map. */
const RINGS = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };

/* Draws the circle, only on the picture it belongs to. */
function pastRing() {
  const x = talked();
  const on = ringOn && shown === x.key;
  const [lon, lat, km] = x.ring || [];
  const pts = on
    ? Array.from({ length: 73 }, (_, i) => {
        const a = i * 5 * rad;
        return [
          lon + (km / 111.2 / Math.cos(lat * rad)) * Math.sin(a),
          lat + (km / 111.2) * Math.cos(a)
        ];
      })
    : [];
  map.getSource('ring')?.setData({
    type: 'FeatureCollection',
    features: on
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }]
      : []
  });
}

/* On a phone the storm sits below the box in the corner. */
const toStorm = (center, x, duration) =>
  map.easeTo({
    center,
    zoom: x.zoom - (innerWidth <= 999 ? 0.7 : 0),
    offset:
      innerWidth <= 999
        ? [0, ($('plate').offsetTop - $('map').offsetTop + $('plate').offsetHeight) / 2]
        : [0, 0],
    duration
  });

/* ---------- Its words ---------- */

/* Puts the storm's name and date everywhere on the page. */
function pastWords() {
  const x = talked();
  const day = longDate(new Date(past.d.frames[x.key].t));
  document.title = `${past.name}, ${day} | Old storm on radar`;
  $('banner').textContent = `Old storm: ${day}. Not happening now.`;
  $('banner').hidden = false;
  $('play').setAttribute('aria-label', 'Play the storm');
  const find = el('button', {
    type: 'button',
    className: 'main',
    textContent: 'Show me where',
    onclick: () => {
      ringOn = !ringOn;
      find.textContent = ringOn ? 'Hide the circle' : 'Show me where';
      stopLoop();
      if (ringOn) {
        load(x.key, turn).then(
          () => show(x.key),
          () => {}
        );
        toStorm(x.ring.slice(0, 2), x, 600);
      } else {
        pastRing();
      }
    }
  });
  document.querySelector('.top').replaceChildren(
    el('h1', { textContent: past.name }),
    el('p', { className: 'day', textContent: day }),
    el('p', { textContent: past.look }),
    el(
      'div',
      { className: 'do' },
      ...(x.ring ? [find] : []),
      el('a', {
        className: 'button',
        href: 'basics.html#' + past.lesson,
        textContent: 'Back to the lesson'
      })
    )
  );
  $('see').textContent = 'Views of this storm';
  $('see').hidden = past.d.views.length < 2;
  $('views')
    .querySelectorAll('button')
    .forEach(b => {
      b.hidden = !past.d.views.includes(b.dataset.v);
    });
  $('views').style.setProperty('--n', past.d.views.length);
  $('views').hidden = past.d.views.length < 2;
}

/* The other storms, under the words about the view. */
const pastMore = () => [
  el('h2', { textContent: 'More real storms' }),
  el(
    'ul',
    { className: 'storms' },
    ...Object.entries(PAST)
      .filter(([k]) => k !== pastId)
      .map(([k, p]) =>
        el('li', {}, el('a', { href: 'radar.html?storm=' + k, textContent: p.name }))
      )
  ),
  el(
    'p',
    { className: 'more' },
    el('a', { href: 'radar.html', textContent: 'Go to the live radar' })
  )
];

/* RADAR: THE LOOP
   Loads the pictures, shows one at a time and plays them.
   Uses: shared/helpers.js ($, milesText), shared/geometry.js (miles, COMPASS), shared/time.js (clock, until),
     shared/live-data.js (live), shared/places.js (place), shared/map.js (map, ready), views.js (VIEWS), state.js
     (MOST, OLD, view, site, pickedSite, close and more), sweep.js (Sweep), files.js (corners), pictures.js (plan),
     old-storms.js (past, longDate, talked, pastWarnings, pastRing), choose.js (dress), radar-map.js (UNDER). */

'use strict';

/* ---------- Showing one picture ---------- */

/* Gets one picture ready. It's either an image (all radars blended) or numbers for sweep.js to draw. */
async function load(i, myTurn) {
  const f = frames[i];
  f.url ||= f.make();
  let url;
  try {
    url = await f.url;
  } catch (e) {
    f.url = null;
    throw e;
  }
  if (myTurn !== turn) return;
  if (typeof url !== 'string') {
    f.pic = url;
    return;
  }
  if (!map.getSource('r' + i)) {
    map.addSource('r' + i, { type: 'image', url, coordinates: corners(f.box) });
    map.addLayer(
      {
        id: 'r' + i,
        type: 'raster',
        source: 'r' + i,
        paint: {
          'raster-opacity': 0,
          'raster-opacity-transition': { duration: 0 },
          'raster-fade-duration': 0,
          'raster-resampling': 'linear'
        }
      },
      UNDER
    );
  }
}

/* Puts picture number i on the map. */
function show(i) {
  shown = i;
  frames.forEach((_, k) => {
    if (map.getLayer('r' + k)) {
      map.setPaintProperty('r' + k, 'raster-opacity', k === i ? 1 : 0);
    }
  });
  Sweep.use(frames[i].pic || null);
  $('at').max = Math.max(1, frames.length - 1);
  $('at').value = i;
  $('at-text').textContent = clock(frames[i].t);
  tell();
  if (past) {
    pastWarnings();
    pastRing();
  }
}

/* Takes every picture off the map. */
function clearFrames() {
  stopLoop();
  for (let i = 0; i < MOST; i++) {
    if (map.getLayer('r' + i)) {
      map.removeLayer('r' + i);
      map.removeSource('r' + i);
    }
  }
  frames = [];
  if (Sweep.ok) {
    Sweep.clear();
  }
}

/* ---------- The words on the map ---------- */

/* "5 minutes ago" */
const ago = t => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
  return m < 1 ? 'just now' : `${m} minute${m === 1 ? '' : 's'} ago`;
};

/* Writes the box in the corner of the map: the view, the radar and how old the picture is. */
function tell(problem) {
  const V = VIEWS[view];
  const f = frames[shown];
  const w = $('p-when');
  $('p-name').textContent = V.name;
  $('p-what').textContent = V.pro;
  if (past) {
    $('p-from').textContent = `${site.name} radar`;
    w.textContent = problem || (f ? `${longDate(f.t)}, ${clock(f.t)}` : 'Getting the radar');
    w.className = problem ? 'old' : '';
    return;
  }
  $('p-from').textContent = single()
    ? `${site.name} radar${place ? `, ${milesText(miles(site.c, place.c))} from ${place.mid}` : ''}`
    : 'All radars blended';
  const old = f && shown === frames.length - 1 && Date.now() - f.t > OLD;
  w.className = problem || old ? 'old' : '';
  w.textContent =
    problem ||
    (f
      ? old
        ? `This radar is ${ago(f.t).replace(' ago', ' old')}`
        : `${clock(f.t)}, ${ago(f.t)}`
      : 'Getting the radar');
}

/* ---------- Starting and playing ---------- */

/* A quiet refresh gets the new picture ready first, so the map never goes blank while someone is looking at it. */
async function startLoop(quiet) {
  if (!ready || (past && !past.d)) return;
  const myTurn = quiet ? turn : ++turn;
  const stay = past && (frames.length ? shown : talked().key);
  if (!quiet) {
    clearFrames();
    dress();
    tell();
  }
  try {
    const got = await plan(view, site);
    if (myTurn !== turn) return;
    if (automatic() && Date.now() - got.at(-1).t > OLD * 1.5) {
      blend('is running behind');
      return;
    }
    if (quiet) {
      const n = got.at(-1);
      if (+n.t === +frames.at(-1)?.t) {
        tell();
        return;
      }
      n.url = n.make();
      await n.url;
      if (myTurn !== turn || timer || shown !== frames.length - 1) return;
      clearFrames();
    }
    frames = got;
    const i = stay ?? frames.length - 1;
    if (past) {
      shown = i;
      tell();
    }
    await load(i, myTurn);
    if (myTurn !== turn) return;
    show(i);
    if (frames[i].since) {
      $('since').textContent = `Rain since ${until(frames[i].since)}`;
    }
    if (frames[i].move) {
      const m = frames[i].move;
      $('moving').textContent =
        m.mph < 3
          ? 'The Weather Service lists no storm movement right now, so this looks the same as Velocity.'
          : `The Weather Service ${past ? 'had' : 'has'} these storms moving ${
              COMPASS[Math.round((m.from + 180) / 45) % 8]
            } at about ${Math.round(m.mph / 5) * 5} mph.`;
    }
    live.radar = view;
  } catch (e) {
    console.warn('Radar failed', e);
    if (quiet) {
      if (myTurn === turn) {
        tell();
      }
      return;
    }
    if (myTurn === turn && automatic()) {
      blend('won\u2019t load right now');
      return;
    }
    if (myTurn === turn) {
      tell('This radar won\u2019t load right now');
      live.radar = 'failed';
    }
  }
}

/* Stops the loop. */
function stopLoop() {
  clearTimeout(timer);
  timer = 0;
  $('play').classList.remove('on');
  $('play').setAttribute('aria-label', past ? 'Play the storm' : 'Play the last hour');
  $('play-text').textContent = 'Play';
}

/* Loads every picture, then plays them. Pressed again, it stops. */
async function playLoop() {
  if (timer) {
    stopLoop();
    return;
  }
  const myTurn = turn;
  if (frames.length < 2) return;
  timer = -1;
  $('play').classList.add('on');
  $('play').setAttribute('aria-label', 'Pause');
  $('play-text').textContent = 'Pause';
  let n = 0;
  $('at-text').textContent = 'Loading';
  const kept = await Promise.all(
    frames.map((_, i) =>
      load(i, myTurn).then(
        () => {
          n++;
          return true;
        },
        () => false
      )
    )
  );
  if (myTurn !== turn || !timer) return;
  if (n < 2) {
    stopLoop();
    show(shown);
    return;
  }
  const step = () => {
    let i = shown;
    do i = (i + 1) % frames.length;
    while (!kept[i]);
    show(i);
    timer = setTimeout(step, i === frames.length - 1 ? 1500 : 420);
  };
  step();
}

/* ---------- When the closest radar is down ---------- */

/* The closest radar was our choice, not theirs. If it's down, show every radar blended and say so. */
const automatic = () => !past && view === 'rain' && close && !pickedSite;

/* Switches to every radar blended, and says why. */
function blend(why) {
  close = false;
  $('note').textContent = `The ${site.name} radar ${why}, so this is all radars blended.`;
  startLoop();
}

/* RADAR: CHOOSING A VIEW OR A RADAR
   What the buttons do.
   Uses: shared/settings.js (SITES), shared/helpers.js ($, el), shared/geometry.js (miles), shared/places.js
     (place), shared/map.js (map), colors.js (colorBar), views.js (VIEWS), state.js (view, site, pickedSite, close,
     pickedAll, single), old-storms.js (past, pastMore), loop.js (startLoop), radar-map.js (dots, moved), start.js
     (fit). */

'use strict';

/* Writes the words and the color key for the view that's on. */
function dress() {
  const V = VIEWS[view];
  const box = $('scale');
  $('loop').hidden = !!V.still;
  $('since').hidden = !V.still;
  $('since').textContent = '';
  document
    .querySelectorAll('#views button')
    .forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
  if (V.kinds) {
    box.replaceChildren(
      el(
        'div',
        { className: 'kinds' },
        ...V.kinds.map(([n, s]) => {
          const i = el('i');
          i.style.background = colorBar(s, 5, 60);
          return el('div', {}, i, el('b', { textContent: n }));
        })
      ),
      el('p', { textContent: 'This is up in the air. It can dry up before it lands.' })
    );
  } else {
    const [s, lo, hi, marks] = V.scale;
    const b = el('div', { className: 'bar' });
    const ol = el('ol');
    b.style.background = colorBar(s, lo, hi);
    for (const [v, t, extra] of marks) {
      const li = el('li', { textContent: t, className: extra ? 'extra' : '' });
      li.style.left = ((v - lo) / (hi - lo)) * 100 + '%';
      ol.append(li);
    }
    box.replaceChildren(b, ol);
  }
  $('read').replaceChildren(
    el('h2', {
      textContent: `Reading ${/^(CC|Storm)/.test(V.name) ? V.name : V.name.toLowerCase()}`
    }),
    ...V.says.map(x => el('blockquote', {}, el('p', { textContent: x.q }))),
    ...(view === 'srv' ? [el('p', { id: 'moving' })] : []),
    el('p', { textContent: V.more }),
    ...(V.says.length
      ? [
          el(
            'p',
            { className: 'fine' },
            V.says.length > 1 ? 'Quotes: ' : 'Quote: ',
            el('a', {
              href: V.says[0].u,
              textContent:
                V.says[0].who ||
                'JetStream, the National Weather Service\u2019s online weather school'
            }),
            '.'
          )
        ]
      : []),
    el(
      'p',
      { className: 'more' },
      el('a', { href: 'basics.html#' + V.learn, textContent: 'Learn to read radar, step by step' })
    ),
    ...(past ? pastMore() : [])
  );
  radars();
}

/* ---------- Choosing a radar ---------- */

/* Which radar is on, and which one is closest to the town. */
function radars() {
  if (past) return;
  const by = place && nearest();
  $('pick-name').textContent = single() ? site.name : 'All radars';
  for (const d of dots) {
    const b = d.getElement();
    b.setAttribute('aria-pressed', single() && d.s === site);
    b.classList.toggle('by', d.s === by);
    b.querySelector('small').textContent = d.s === by ? 'closest' : '';
    b.setAttribute(
      'aria-label',
      `Use the ${d.s.name} radar${d.s === by ? `, the closest to ${place.mid}` : ''}`
    );
  }
  $('all').hidden = view !== 'rain';
  map?.getSource('spot')?.setData({
    type: 'FeatureCollection',
    features: single()
      ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: site.c } }]
      : []
  });
}

/* The radars stay off the map until someone asks for them. Picking one puts the map back where it was. */
let cameFrom = null;

/* Opens or closes the map of radars. */
function picking(on) {
  if (on === !!cameFrom) return;
  for (const d of dots) {
    on ? d.addTo(map) : d.remove();
  }
  $('picker').hidden = !on;
  $('mapwrap').classList.toggle('picking', on);
  $('pick').setAttribute('aria-expanded', on);
  moved = true;
  const was = { center: map.getCenter(), zoom: map.getZoom() };
  document.body.classList.toggle('choosing', on);
  if (on) {
    document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  }
  fit();
  map.resize();
  if (on) {
    cameFrom = was;
    const x = SITES.map(s => s.c[0]);
    const y = SITES.map(s => s.c[1]);
    const side = innerWidth <= 999 ? 84 : 110;
    map.fitBounds(
      [
        [Math.min(...x), Math.min(...y)],
        [Math.max(...x), Math.max(...y)]
      ],
      { padding: { top: 90, bottom: 40, left: side, right: side }, duration: 500 }
    );
  } else {
    map.easeTo({ ...cameFrom, duration: 500 });
    cameFrom = null;
  }
}

/* Someone picked every radar blended. */
function pickAll() {
  close = false;
  pickedAll = true;
  pickedSite = false;
  $('note').textContent = '';
  startLoop();
}

/* The radar closest to the chosen town. */
const nearest = () =>
  place ? SITES.reduce((a, b) => (miles(b.c, place.c) < miles(a.c, place.c) ? b : a)) : SITES[0];

/* Switches to one radar. byHand is true when the reader picked it. */
function useSite(s, byHand) {
  site = s;
  if (byHand && view === 'rain') {
    close = true;
  }
  pickedSite = byHand;
  $('note').textContent = '';
  const back = cameFrom;
  if (back) {
    picking(false);
  }
  startLoop();
  if (back) {
    $('pick').focus({ preventScroll: true });
  }
  /* If the radar can't see the part of the map that's showing, go to the radar. */
  if (byHand && miles(s.c, back ? back.center.toArray() : map.getCenter().toArray()) > 125) {
    moved = true;
    map.easeTo({
      center: s.c,
      zoom: Math.min(back ? back.zoom : map.getZoom(), 7.5),
      duration: 500
    });
  }
}

/* ---------- Choosing a view ---------- */

/* Switches to another view. */
function useView(v) {
  view = v;
  startLoop();
}

/* RADAR: THE MAP
   Dark street map, county lines, warnings and the pin.
   Uses: shared/settings.js (STALE, BOUNDS, RANK, SITES), shared/helpers.js ($, el, list), shared/live-data.js
     (live, current, alertsFor), shared/places.js (counties, place, whereIn), shared/search.js (shortName),
     shared/map.js (map, ready, empty, inView, setPin), sweep.js (Sweep), old-storms.js (past, talked, pastWarnings,
     RINGS, toStorm), loop.js (startLoop), choose.js (useSite). */

'use strict';

/* The first layer with words on it. Radar goes under this, so town names stay on top. */
let UNDER = '';

/* The radar buttons that show when you're choosing one. */
let dots = [];

/* The outline color of each warning. */
const TINTS = {
  'Tornado Warning': '#ff2020',
  'Extreme Wind Warning': '#ff2020',
  'Severe Thunderstorm Warning': '#ffd400',
  'Flash Flood Warning': '#19e06a'
};

/* Makes the street map dark. The radar page stays dark in light mode too, because radar colors are easier to see that way. */
function night() {
  const L = map.getStyle().layers;
  UNDER = L.find(l => l.type === 'symbol').id;
  for (const l of L) {
    if (l.type === 'background') {
      map.setPaintProperty(l.id, 'background-color', '#0a111d');
    } else if (l.id === 'water') {
      map.setPaintProperty(l.id, 'fill-color', '#02060d');
    } else if (l.type === 'fill') {
      map.setLayoutProperty(l.id, 'visibility', 'none');
    } else if (
      /^highway_(motorway|major)_(casing|subtle)$/.test(l.id) ||
      /railway|taxiway|runway|outline/.test(l.id)
    ) {
      map.setLayoutProperty(l.id, 'visibility', 'none');
    } else if (/^(highway|tunnel|road|waterway)/.test(l.id) && l.type === 'line') {
      map.setPaintProperty(l.id, 'line-color', '#2a3850');
    } else if (l.id === 'highway_ref' || l.id === 'place_state' || l.id === 'water_name') {
      map.setLayoutProperty(l.id, 'visibility', 'none');
    }
  }
  /* The interstates and county lines go over the radar, so you can still find yourself. */
  if (map.getLayer('highway_motorway_inner')) {
    map.moveLayer('highway_motorway_inner', UNDER);
    map.setPaintProperty('highway_motorway_inner', 'line-color', 'rgba(20,28,44,.55)');
  }
}

/* Adds our layers. It can only run once the map and the counties are both ready. */
function build() {
  if (!ready || !counties || (past && !past.d) || map.getSource('county')) return;
  night();
  map.addSource('county', { type: 'geojson', data: counties });
  map.addSource('warn', { type: 'geojson', data: empty });
  map.addLayer(
    {
      id: 'county-line',
      type: 'line',
      source: 'county',
      paint: {
        'line-color': '#fff',
        'line-opacity': 0.5,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 11, 1.8]
      }
    },
    UNDER
  );
  for (const l of ['boundary_state']) {
    if (map.getLayer(l)) {
      map.setPaintProperty(l, 'line-color', '#fff');
      map.setPaintProperty(l, 'line-opacity', 0.9);
      map.setPaintProperty(l, 'line-width', 2);
    }
  }
  map.addLayer(
    {
      id: 'warn-edge',
      type: 'line',
      source: 'warn',
      layout: { 'line-join': 'round' },
      paint: { 'line-color': '#fff', 'line-width': 6 }
    },
    UNDER
  );
  map.addLayer(
    {
      id: 'warn-line',
      type: 'line',
      source: 'warn',
      layout: { 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 3.2 }
    },
    UNDER
  );
  UNDER = map.getLayer('highway_motorway_inner') ? 'highway_motorway_inner' : 'county-line';
  map.addLayer(Sweep, UNDER);
  /* A phone can take the graphics card away from a page in the background. The map brings back its own layers, but not this one. */
  map.on('webglcontextrestored', () =>
    map.once('styledata', () => {
      if (!map.getLayer('sweep')) {
        map.addLayer(Sweep, UNDER);
      }
    })
  );
  map.addSource('spot', { type: 'geojson', data: empty });
  map.addLayer({
    id: 'spot',
    type: 'circle',
    source: 'spot',
    paint: {
      'circle-radius': 4.5,
      'circle-color': '#fff',
      'circle-stroke-color': '#101a2c',
      'circle-stroke-width': 2.5
    }
  });
  dots = (past ? [] : SITES).map(s => {
    const b = el(
      'button',
      {
        type: 'button',
        className: 'site-dot',
        title: `Use the ${s.name} radar (${s.id})`,
        onclick: e => {
          e.stopPropagation();
          useSite(s, true);
        }
      },
      el('span', { textContent: s.name }),
      el('small')
    );
    const m = new maplibregl.Marker({ element: b }).setLngLat(s.c);
    m.s = s;
    return m;
  });
  if (!past) {
    map.on('moveend', drawWarnings);
  } else {
    map.on('moveend', pastWarnings);
    map.addSource('ring', RINGS);
    map.addLayer({
      id: 'ring-edge',
      type: 'line',
      source: 'ring',
      paint: { 'line-color': '#101a2c', 'line-width': 9 }
    });
    map.addLayer({
      id: 'ring-line',
      type: 'line',
      source: 'ring',
      paint: { 'line-color': '#fff', 'line-width': 4 }
    });
  }
  map.on('movestart', e => {
    if (e.originalEvent) {
      moved = true;
    }
  });
  drawWarnings();
  aim(true);
  startLoop();
  /* The map credits fold into their (i) button on a phone, so they don't cover the storms. */
  if (innerWidth <= 999) {
    setTimeout(
      () =>
        document
          .querySelector('.maplibregl-ctrl-attrib')
          ?.classList.remove('maplibregl-compact-show'),
      5000
    );
  }
}

/* ---------- Warnings on top ---------- */

/* The box says first whether the town itself is warned. Then it lists only the warnings on the part of the map that's showing, and where they are.
   A plain list of every warning in the state sat here once, right by the town's name, and read like they were all for the town. */
function drawWarnings() {
  if (past) return;
  const fresh = Date.now() - live.alertsAt < STALE;
  const all = fresh ? current().filter(a => a.geometry && TINTS[a.properties.event]) : [];
  const rank = a => RANK.indexOf(a.properties.event);
  const here = $('p-here');
  const hits = fresh && place?.looked ? alertsFor(place) : [];
  const kinds = re => [...new Set(hits.map(x => x.a.properties.event).filter(e => re.test(e)))];
  const warned = kinds(/ Warning$/);
  const watch = kinds(/(Tornado|Thunderstorm|Flood) Watch$/);
  const town = place && shortName(place.name);
  const box = e => {
    const i = el('i');
    i.style.borderColor = TINTS[e];
    return TINTS[e] ? i : '';
  };
  const lines = warned.length
    ? warned.map(e => [
        box(e),
        `${e} for ${
          hits.filter(x => x.a.properties.event === e).every(x => x.part) ? 'part of ' : ''
        }${town}`
      ])
    : [
        [
          '',
          !live.tried
            ? ''
            : !fresh
            ? 'Warnings can\u2019t be checked right now'
            : !place?.looked
            ? ''
            : `No warnings for ${town} right now${
                watch.length ? `, but there\u2019s a ${list(watch)}` : ''
              }`
        ]
      ];
  if (here.textContent !== lines.map(x => x[1]).join('')) {
    here.replaceChildren(
      ...lines.map(x => el('span', {}, x[0], el('span', { textContent: x[1] })))
    );
  }
  here.hidden = !here.textContent;
  here.className = warned.length ? 'warned' : live.tried && !fresh ? 'old' : '';
  if (!map?.getSource('warn')) return;
  map.getSource('warn').setData({
    type: 'FeatureCollection',
    features: [...all]
      .sort((a, b) => rank(b) - rank(a))
      .map(a => ({
        type: 'Feature',
        properties: { color: TINTS[a.properties.event] },
        geometry: a.geometry
      }))
  });
  const seen = all.filter(a => !warned.includes(a.properties.event) && inView(a.geometry));
  $('p-warn').replaceChildren(
    ...RANK.map(e => [e, seen.filter(a => a.properties.event === e)])
      .filter(x => x[1].length)
      .map(([e, as]) =>
        el('li', {}, box(e), el('span', {}, el('b', { textContent: e }), ` ${whereIn(as)}`))
      )
  );
  /* The box grows with more warnings. If it now covers the pin, and nobody has moved the map, slide the map down. */
  if (place && !moved && !map.isMoving()) {
    const { x, y } = map.project(place.c);
    if (y > 0 && y < pinLow() - 1 && x < $('plate').offsetLeft + $('plate').offsetWidth + 14) {
      aim(true);
    }
  }
}

/* ---------- Where the map points ---------- */

/* Has the reader moved the map? If so, we don't move it back. */
let moved = false;

/* On a phone the pin sits below the box in the corner. A pin is 41 pixels tall. */
const pinLow = () =>
  innerWidth <= 999
    ? Math.min($('map').clientHeight - 24, $('plate').offsetTop + $('plate').offsetHeight + 46)
    : 0;

/* Points the map at the town or the old storm. */
function aim(fast) {
  moved = false;
  if (past) {
    const x = talked();
    toStorm(x.c, x, 0);
    return;
  }
  if (place) {
    setPin(place.c);
    map.easeTo({
      center: place.c,
      zoom: innerWidth <= 999 ? 7.1 : 7.9,
      offset: innerWidth <= 999 ? [0, Math.max(48, pinLow() - $('map').clientHeight / 2)] : [0, 0],
      duration: fast ? 0 : 900
    });
  } else {
    map.fitBounds(BOUNDS, { padding: 24, duration: 0 });
  }
}

/* RADAR: START
   Runs when the page opens, and connects every button. Begin here and follow each name to its own file.
   Uses: shared/settings.js (SITES), shared/helpers.js ($, el), shared/time.js (clock), shared/live-data.js
     (keepAlertsFresh, strip), shared/places.js (place, loadPlaces, asPlace, outline, remember, startTown),
     shared/search.js (onPick, nameIn, setupSearch), shared/map.js (map, startMap), colors.js (colorBar), views.js
     (VIEWS), state.js (view, site, pickedSite, close, pickedAll, frames and more), files.js (download),
     old-storms.js (ASKED, past, here, pastWords), loop.js (load, show, tell, startLoop, stopLoop, playLoop),
     choose.js (dress, cameFrom, picking, pickAll, nearest, useView), radar-map.js (build, drawWarnings, aim). */

'use strict';

/* New warnings arrived. */
function onAlerts() {
  drawWarnings();
  strip();
}

/* The radar page doesn't show storm risk, so there is nothing to do. */
function onRisk() {}

/* Someone picked a town: find its closest radar and go there. */
function chooseTown(t) {
  const p = (place = asPlace(t));
  if (past) {
    outline(p).then(() => {
      p.looked = true;
      strip();
    });
    nameIn(place.mid);
    return;
  } /* only for the red strip, if a real warning comes out */
  nameIn(place.mid);
  $('note').textContent = '';
  remember(t.s);
  if (!pickedSite) {
    site = nearest();
    if (!pickedAll) {
      close = true;
    }
  }
  onAlerts();
  if (map?.getSource('county')) {
    aim();
    startLoop();
  }
  /* A warning can cover part of a town and miss its center, so the town's outline decides. Until it loads, the box doesn't say either way. */
  outline(p).then(ok => {
    p.looked = true;
    if (p !== place) return;
    if (!ok) {
      $(
        'note'
      ).textContent = `The outline for ${p.name} didn\u2019t load, so only its center is being checked.`;
    }
    onAlerts();
  });
}

/* ---------- Buttons ---------- */

$('views').append(
  ...Object.entries(VIEWS).map(([k, V]) => {
    const i = el('i');
    const b = el(
      'button',
      { type: 'button', onclick: () => useView(k) },
      i,
      el(
        'b',
        {},
        el('span', { className: 'long', textContent: V.name, style: 'font:inherit;color:inherit' }),
        el('span', {
          className: 'short',
          textContent: V.short,
          style: 'font:inherit;color:inherit'
        })
      ),
      el('span', { textContent: V.pro })
    );
    b.dataset.v = k;
    i.style.setProperty(
      '--sw',
      V.kinds
        ? 'linear-gradient(90deg, #22b52c 33%, #4d95ff 33% 67%, #ff3fdc 67%)'
        : colorBar(V.scale[0], V.scale[1], V.scale[2])
    );
    return b;
  })
);

$('play').onclick = playLoop;

$('pick').onclick = () => {
  if (map?.getSource('spot')) {
    picking(!cameFrom);
  }
};

$('all').onclick = () => {
  picking(false);
  pickAll();
};

$('nevermind').onclick = () => {
  picking(false);
  $('pick').focus();
};

addEventListener('keydown', e => {
  if (e.key === 'Escape' && cameFrom) {
    picking(false);
  }
});

$('at').oninput = async e => {
  const i = +e.target.value;
  const myTurn = turn;
  stopLoop();
  if (!frames[i]) return;
  $('at-text').textContent = clock(frames[i].t);
  try {
    await load(i, myTurn);
    if (myTurn === turn && +$('at').value === i) {
      show(i);
    }
  } catch {}
};

/* ---------- Search ---------- */

/* On an old storm, the bar goes back to the live radar for the town you pick. */
setupSearch();

if (past) {
  onPick = t => {
    location.href = `radar.html?town=${t.s}`;
  };
}

/* ---------- Fitting the map on a phone ---------- */

/* On a phone the map takes what's left between the two choices on top and the buttons at the bottom. */
const tabs = document.querySelector('.site nav');

/* Tells the style sheet how much room the buttons take, so the map can fill the rest. */
const fit = () =>
  document.body.style.setProperty(
    '--used',
    `${Math.ceil(
      $('mapwrap').getBoundingClientRect().top +
        scrollY +
        $('views').offsetHeight +
        (getComputedStyle(tabs).position === 'fixed' ? tabs.offsetHeight : 0)
    )}px`
  );

/* Does that again whenever one of them changes size. */
const sized = new ResizeObserver(() =>
  requestAnimationFrame(() => {
    fit();
    map?.resize();
  })
);

for (const s of ['#strip', '.top', '#views']) {
  sized.observe(document.querySelector(s));
}

addEventListener('resize', fit);

fit();

/* ---------- Start ---------- */

(async () => {
  const asked = ASKED.get('view');
  close = ASKED.has('close');
  if (VIEWS[asked]) {
    view = asked;
  }
  if (past) {
    document.body.classList.add('past');
    try {
      past.d = await (await download(here('storm.json'))).json();
    } catch (e) {
      console.warn('Storm failed', e);
      $('p-when').textContent = 'This storm won\u2019t load right now';
      return;
    }
    site = SITES.find(s => s.id === past.d.site);
    if (!past.d.views.includes(view)) {
      view = 'rain';
    }
    pastWords();
  }
  dress();
  startMap(() => {}, build);
  map.cooperativeGestures.disable();
  if (await loadPlaces()) {
    const { town } = startTown();
    if (town) {
      chooseTown(town);
    }
    build();
  }
  keepAlertsFresh();
  if (past) return;
  setInterval(() => {
    if (!timer && !document.hidden && shown === Math.max(0, frames.length - 1)) {
      startLoop(frames.length > 0);
    }
  }, 2 * 6e4);
  setInterval(() => {
    if (frames.length && !timer) {
      tell();
    }
  }, 3e4);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && frames.length && !timer && shown === frames.length - 1) {
      startLoop(true);
    }
  });
})();
