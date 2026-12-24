/* Draws one radar's own readings straight onto the map. Each reading is a small wedge: a quarter mile or less deep, and half a degree wide.
   The graphics card works out which reading is under every dot of the screen, so the picture stays sharp however far you zoom in.
   Sweep.use(picture) shows one. A picture is { s: radar, r: file from readRadar, ramp, ... }, made by the views in radar.js. */
'use strict';
const SWEEP_KM = 230; /* 143 miles. Past this the beam is too high to tell you much. */
/* a: where a point is on the map. b: how many kilometers east and north of the radar it is. Both are worked out in sweepMesh. */
const SWEEP_V = 'attribute vec2 a, b; uniform mat4 m; varying vec2 d, e; void main() { d = a; e = b; gl_Position = m * vec4(a, 0., 1.); }';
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
const Sweep = {
  id: 'sweep', type: 'custom', renderingMode: '2d', now: null, ok: false, kept: new Map(),
  onAdd(m, gl) {
    this.map = m; this.gl = gl; this.kept.clear();
    const part = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const p = this.p = gl.createProgram(); gl.attachShader(p, part(gl.VERTEX_SHADER, SWEEP_V)); gl.attachShader(p, part(gl.FRAGMENT_SHADER, SWEEP_F)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'program');
    this.u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; this.u[n] = gl.getUniformLocation(p, n); }
    this.a = gl.getAttribLocation(p, 'a'); this.b = gl.getAttribLocation(p, 'b'); this.box = gl.createBuffer(); this.order = gl.createBuffer(); this.at = null; this.ok = true;
  },
  use(pic) { this.now = pic; this.map?.triggerRepaint(); },
  /* Forgets the pictures it was holding for the last view. */
  clear() { const gl = this.gl; this.now = null; for (const t of this.kept.values()) gl.deleteTexture(t); this.kept.clear(); this.map?.triggerRepaint(); },
  tex(unit, src, w, h, kind) {
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); let t = this.kept.get(src);
    if (t) { gl.bindTexture(gl.TEXTURE_2D, t); return; }
    this.kept.set(src, t = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl[kind], w, h, 0, gl[kind], gl.UNSIGNED_BYTE, src);
    for (const [k, v] of [['MIN_FILTER', 'NEAREST'], ['MAG_FILTER', 'NEAREST'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
  },
  render(gl, args) {
    const f = this.now; if (!f) return; const u = this.u, lat = f.s.c[1] * rad, X = (f.s.c[0] + 180) / 360, y1 = my(f.s.c[1]), Y = .5 - y1 / (2 * Math.PI), M = args.defaultProjectionData.mainMatrix;
    /* Everything is measured from the radar itself. Measured from the edge of the world, the numbers would be too long for a graphics card to keep exact. */
    const m = Array.from(M); for (let i = 0; i < 4; i++) m[12 + i] = M[i] * X + M[4 + i] * Y + M[12 + i];
    gl.useProgram(this.p); gl.uniformMatrix4fv(u.m, false, new Float32Array(m));
    const a = f.r.table, b = f.mask?.table;
    this.tex(0, a.aim, 3600, 1, 'RGBA'); this.tex(1, a.data, a.w, a.h, 'LUMINANCE'); this.tex(2, f.ramp, RAMP_W, 3, 'RGBA');
    this.tex(3, (b || a).aim, 3600, 1, 'RGBA'); this.tex(4, (b || a).data, (b || a).w, (b || a).h, 'LUMINANCE'); if (f.kind) this.tex(5, f.kind.px, f.kind.w, f.kind.h, 'LUMINANCE');
    ['aim', 'data', 'ramp', 'aim2', 'data2', 'kind'].forEach((n, i) => gl.uniform1i(u[n], n === 'kind' && !f.kind ? 1 : i));
    gl.uniform2f(u.size, a.w, a.h); gl.uniform2f(u.size2, (b || a).w, (b || a).h); gl.uniform2f(u.scale, ...f.scale); gl.uniform2f(u.scale2, ...(f.maskScale || [1, 0])); gl.uniform2f(u.storm, ...(f.storm || [0, 0]));
    gl.uniform1f(u.dot_, 40075 * Math.cos(lat) / (512 * 2 ** this.map.getZoom() * (this.map.getPixelRatio?.() || devicePixelRatio))); gl.uniform1f(u.floor_, f.floor ?? -9); gl.uniform1f(u.odd, f.odd ? 1 : 0); gl.uniform1f(u.masked, b ? 1 : 0); gl.uniform1f(u.kinds, f.kind ? 1 : 0);
    if (f.kind) { const [w, s, e, n] = f.kind.box, kx = 360 / (e - w), ky = 2 * Math.PI / (my(n) - my(s)); gl.uniform4f(u.kindAt, (f.s.c[0] - w) / (e - w), (my(n) - y1) / (my(n) - my(s)), kx, ky); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.box); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.order);
    if (this.at !== f.s) { const { points, order } = sweepMesh(f.s.c); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW); this.many = order.length; this.at = f.s; }
    gl.enableVertexAttribArray(this.a); gl.vertexAttribPointer(this.a, 2, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(this.b); gl.vertexAttribPointer(this.b, 2, gl.FLOAT, false, 16, 8);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.drawElements(gl.TRIANGLES, this.many, gl.UNSIGNED_SHORT, 0);
  }
};
/* A net of 49 by 49 points around the radar. Each knows how far east and north of the radar it is, following the curve of the earth.
   JavaScript does this math because it keeps twice as many digits as a graphics card. Between points the error is about a yard. */
function sweepMesh([lon, lat]) {
  const N = 48, half = SWEEP_KM / 40075 / Math.cos(lat * rad) * 1.06, y1 = my(lat), s1 = Math.sin(lat * rad), c1 = Math.cos(lat * rad), points = new Float32Array((N + 1) ** 2 * 4), order = new Uint16Array(N * N * 6); let n = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = (i / N * 2 - 1) * half, y = (j / N * 2 - 1) * half, dl = x * 2 * Math.PI, la = 2 * Math.atan(Math.exp(y1 - y * 2 * Math.PI)) - Math.PI / 2, s2 = Math.sin(la), c2 = Math.cos(la);
    const east = Math.sin(dl) * c2, north = c1 * s2 - s1 * c2 * Math.cos(dl), h = Math.hypot(east, north), km = 6371 * Math.atan2(h, s1 * s2 + c1 * c2 * Math.cos(dl)), k = h ? km / h : 6371; points.set([x, y, east * k, north * k], (j * (N + 1) + i) * 4);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; order.set([a, a + 1, b, b, a + 1, b + 1], n); n += 6; }
  return { points, order };
}
/* The rows of one file, side by side, and a list that says which row covers each tenth of a degree. */
function sweepTable(r) {
  const w = Math.min(r.bins, SWEEP_KM * 4), h = r.rays.length, data = new Uint8Array(w * h), aim = new Uint8Array(3600 * 4);
  r.rays.forEach((y, i) => { data.set(y.d.subarray(0, w), i * w); const a = Math.round(y.a * 10), n = Math.round(y.w * 10) || 10; for (let k = 0; k <= n; k++) { const j = (a + k) % 3600 * 4; aim[j] = i & 255; aim[j + 1] = i >> 8; aim[j + 3] = 255; } });
  return { w, h, data, aim };
}
/* Up to three color scales in one small picture: one row each. Lowest value on the left. */
const RAMP_W = 1024;
function rampRows(scales, lo, hi) {
  const px = new Uint8Array(RAMP_W * 3 * 4), inks = scales.map(ramp);
  for (let k = 0; k < 3; k++) for (let i = 0; i < RAMP_W; i++) { const c = (inks[k] || inks[0])(lo + (hi - lo) * (i + .5) / RAMP_W) || [0, 0, 0], j = (k * RAMP_W + i) * 4; px[j] = c[0]; px[j + 1] = c[1]; px[j + 2] = c[2]; px[j + 3] = 255; }
  return px;
}
