/* Made-up warnings for practice. Every one is random: its shape, size, angle, kind and how close it comes to town. */
'use strict';
const KINDS = {
  tornado: { name: 'tornado warning', size: [.8, 1.2], act: 'you\'d go to your safe place right then' },
  storm: { name: 'severe thunderstorm warning', size: [1.2, 1.7], act: 'you\'d go inside and stay away from windows' },
  flood: { name: 'flash flood warning', size: [.8, 1.3], act: 'you\'d get to higher ground and stay off flooded roads' },
  watch: { name: 'tornado watch', act: 'you\'d keep your phone on and know where your safe place is' }
};
const rnd = (a, b) => a + Math.random() * (b - a), oneOf = a => a[Math.floor(Math.random() * a.length)];
const turn = (pts, a) => pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);

/* Outlines in miles from the middle. Storm warnings start narrow and widen the way the storm is going, usually northeast. */
function stormShape(s) {
  const len = rnd(20, 40) * s, back = rnd(4.5, 8) * s, front = back + rnd(2, 8) * s;
  const edge = way => {
    const pts = [[-len / 2 * rnd(.85, 1.1), way * back * rnd(.8, 1.15)], [len / 2 * rnd(.85, 1.15), way * front * rnd(.8, 1.15)]], t = rnd(.3, .7);
    if (Math.random() < .55) pts.splice(1, 0, [len * (t - .5), way * (back + (front - back) * t) * rnd(.85, 1.25)]);
    return pts;
  };
  const nose = Math.random() < .35 ? [[len / 2 * rnd(1.1, 1.3), rnd(-.4, .4) * front]] : [];
  return turn([...edge(-1), ...nose, ...edge(1).reverse()], rnd(-10, 65) * rad);
}
/* Flood warnings follow where the rain fell, so they're lumpier and don't point anywhere. */
function floodShape(s) {
  const n = 6 + Math.floor(Math.random() * 4), wide = rnd(10, 20) * s, tall = wide * rnd(.55, .95);
  return turn(Array.from({ length: n }, (_, i) => { const a = (i + rnd(-.25, .25)) * 2 * Math.PI / n, r = rnd(.75, 1.2); return [wide * r * Math.cos(a), tall * r * Math.sin(a)]; }), rnd(0, 180) * rad);
}
/* A warning that has the middle of town at least `room` miles inside it, or passes outside by `gap` miles.
   One that only clips the edge of town is never used, since "part of it" isn't a fair yes or no. */
function makeWarning(p, { kind, inside, room = 2, gap = [3, 18], scale = 1, others = [] }) {
  const kx = 69.17 * Math.cos(p.c[1] * rad), ky = 69.05, round = n => Math.round(n * 100) / 100;
  for (let tries = 0; tries < 1500; tries++) {
    const pts = (kind === 'flood' ? floodShape : stormShape)(rnd(...KINDS[kind].size) * scale), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), pad = inside ? 0 : gap[1];
    /* Pick where town falls, then slide the shape there. */
    const x = rnd(Math.min(...xs) - pad, Math.max(...xs) + pad), y = rnd(Math.min(...ys) - pad, Math.max(...ys) + pad), at = (u, v) => [round(p.c[0] + (u - x) / kx), round(p.c[1] + (v - y) / ky)];
    const ring = pts.map(q => at(...q)), c = at(0, 0), geom = { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
    if (inPolys(p.c, polysOf(geom)) !== inside) continue;
    const d = edgeFrom(p.c, geom).d;
    if (inside ? d < room : d < gap[0] || d > gap[1]) continue;
    const covers = cover(p, geom);
    if (!inside && (covers || p.shape?.some(q => q[0].some(v => edgeFrom(v, geom).d < gap[0] / 2)))) continue;
    if (others.some(o => miles(o.c, c) < 45 || edgesCross(polysOf(o.geom), polysOf(geom))) || !countyAt(c)) continue;
    return { kind, inside, part: covers === 1, geom, c };
  }
  return null;
}
/* A watch covers whole counties, so this one is a slanted box of them. */
function makeWatch(p, inside) {
  const nextTo = p.co.flatMap(id => counties.byId[id].properties.nb.map(x => x[0]));
  for (let tries = 0; tries < 1500; tries++) {
    const mid = [p.c[0] + rnd(-2, 2), p.c[1] + rnd(-1.7, 1.7)], a = rnd(15, 65) * rad, long = rnd(55, 110), wide = rnd(28, 50), kx = 69.17 * Math.cos(mid[1] * rad);
    const ids = counties.features.map(f => f.properties).filter(({ c }) => { const [[u, v]] = turn([[(c[0] - mid[0]) * kx, (c[1] - mid[1]) * 69.05]], -a); return Math.abs(u) < long && Math.abs(v) < wide; }).map(x => x.id);
    if (ids.length < 6 || ids.length > 26) continue;
    if (inside ? !p.co.every(id => ids.includes(id)) : p.co.some(id => ids.includes(id)) || !nextTo.some(id => ids.includes(id))) continue;
    const cs = ids.map(id => counties.byId[id].properties.c);
    return { kind: 'watch', inside, ids, geom: { type: 'MultiPolygon', coordinates: ids.flatMap(id => polysOf(counties.byId[id].geometry)) }, c: [0, 1].map(i => cs.reduce((s, x) => s + x[i], 0) / cs.length) };
  }
  return null;
}
/* Level 0: one warning, zoomed in. Level 1: one warning or a watch on the whole state. Level 2: three warnings at once. */
function makeRound(p, level) {
  for (let tries = 0; tries < 8; tries++) {
    const inside = Math.random() < .5, kind = oneOf(['tornado', 'tornado', 'storm', 'flood']);
    if (level && Math.random() < (level === 1 ? .4 : .2)) { const w = makeWatch(p, inside); if (w) return { shapes: [w], right: inside ? 'yes' : 'no' }; continue; }
    if (level < 2) { const w = makeWarning(p, level ? { kind, inside, room: 4, gap: [9, 30], scale: 1.15 } : { kind, inside }); if (w) return { shapes: [w], right: inside ? 'yes' : 'no', close: !level }; continue; }
    const hit = Math.random() < .72, shapes = [makeWarning(p, { kind, inside: hit, room: 4, gap: [10, 35], scale: 1.1 })];
    while (shapes[0] && shapes.length < 3) { const w = makeWarning(p, { kind: oneOf(['tornado', 'storm', 'flood']), inside: false, gap: [12, 320], others: shapes }); if (!w) break; shapes.push(w); }
    if (shapes.length < 3) continue;
    /* Lettered from left to right, so the letters are easy to find. */
    shapes.sort((a, b) => a.c[0] - b.c[0]).forEach((s, i) => { s.letter = 'ABC'[i]; });
    return { shapes, right: shapes.find(s => s.inside)?.letter || 'none' };
  }
  return null;
}
