/* What About page: the Storm Prediction Center's risk level and tornado, wind and hail maps, with the town marked on them.
   Every number, area and color comes from their files. This file only finds the town on them and says where it sits. */
'use strict';
const THREAT = (d, k) => `https://www.spc.noaa.gov/products/outlook/day${d}otlk_${k}.lyr.geojson`;
/* What each percentage is the chance of (what) comes from the legend on the Storm Prediction Center's own maps: "Probability of a tornado within
   25 miles of a point", "damaging thunderstorm winds or wind gusts of 50 knots or higher" (58 mph), "one inch diameter hail or larger". */
const KINDS = {
  torn: { name: 'Tornado', area: 'tornado', what: 'a tornado', top: 3 },
  wind: { name: 'Damaging wind', area: 'damaging wind', what: 'damaging thunderstorm winds, or gusts of 58 mph or higher', top: 3 },
  hail: { name: 'Large hail', area: 'large hail', what: 'hail 1 inch across or larger', top: 2 },
  prob: { name: 'Any severe weather', area: 'severe weather', what: 'severe weather: a tornado, damaging wind or large hail', top: 2 }
};
const DAYS = [['torn', 'wind', 'hail'], ['torn', 'wind', 'hail'], ['prob']];
/* The Storm Prediction Center's own definitions, word for word. Don't reword them.
   https://www.spc.noaa.gov/about/outlooks/ */
const SAYS = [
  'Encloses a 10% or higher probability of thunderstorms.',
  'Includes severe storms of either limited organization and longevity or very low coverage.',
  'Implies organized severe thunderstorms are expected, but usually in low coverage with varying levels of intensity.',
  'Depicts a greater concentration of organized severe thunderstorms with varying levels of intensity.',
  'Indicates potential for widespread severe weather with several tornadoes and/or numerous severe thunderstorms, some of which may be intense.',
  'Suggests a severe weather outbreak is expected from either numerous intense to violent long-track tornadoes or a long-lived derecho system with hurricane-force wind gusts producing widespread damage.'
];
const WORDS = d => `https://www.spc.noaa.gov/products/outlook/day${d}otlk.html`;
const HOUR = 36e5, FRESH = 60 * 60e3; /* An outlook can be upgraded during the day, so don't keep showing one we haven't been able to recheck. */
live.threat = [{}, {}, {}];
let day = 0, states = null;

/* ---------- reading the maps ---------- */
const about = fs => fs?.find(f => f.properties?.VALID)?.properties;
const pctOf = f => Math.round(parseFloat(f.properties.LABEL) * 100) || 0; /* '0.05' is 5. Anything that isn't a percent is 0. */
const bigOf = f => +(/^CIG(\d)/.exec(f.properties.LABEL)?.[1] || 0);
async function refreshThreats() {
  await Promise.all(DAYS.flatMap((kinds, i) => kinds.map(async k => {
    try {
      const j = await getJSON(THREAT(i + 1, k));
      if (!goodMap(j.features)) throw new Error('No threat map');
      live.threat[i][k] = j.features;
    } catch (e) { console.warn('Threat map failed', i + 1, k, e); }
  })));
  live.threatTried = true;
  onRisk();
}
/* The areas on one map. Null when it's missing, out of date, or isn't from the same outlook as the risk level. */
function areasOf(i, k) {
  const fs = live.threat[i]?.[k], mine = about(fs), main = about(live.risk[i]);
  return mine && main && mine.ISSUE === main.ISSUE && spcTime(mine.EXPIRE) > new Date() ? fs : null;
}
/* The highest number that touches any part of the town. */
function threatFor(p, i, k) {
  const fs = areasOf(i, k), out = { pct: 0, big: 0 };
  if (!fs) return null;
  for (const f of fs) {
    const pct = pctOf(f), big = bigOf(f);
    if (big ? big <= out.big : !(pct > out.pct)) continue;
    const c = cover(p, f.geometry);
    if (c && big) out.big = big; else if (c) { out.pct = pct; out.part = c === 1; }
  }
  if (!out.pct) out.big = 0;
  return out;
}
/* The forecaster's own summary for a day. It's for the whole country, so the page says so. */
live.words = [null, null, null];
async function refreshWords() {
  await Promise.all([1, 2, 3].map(async (d, i) => {
    try {
      const r = await fetch(WORDS(d), { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`${r.status} for outlook ${d}`);
      const text = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('pre')?.textContent || '';
      const [, from, to] = /Valid (\d{6})Z - (\d{6})Z/.exec(text) || [], said = /\.\.\.SUMMARY\.\.\.\s*\n([\s\S]*?)(?=\n\s*\n)/.exec(text)?.[1];
      live.words[i] = from && said ? { from, to, said: tidy(said) } : null;
    } catch (e) { console.warn('Outlook summary failed', d, e); }
  }));
  render();
}
/* Only when it covers the same hours as the map, so an old summary never sits next to a new map. */
function summaryFor(i) {
  const w = live.words[i], m = about(live.risk[i]);
  return w && m && w.from === m.VALID.slice(6, 12) && w.to === m.EXPIRE.slice(6, 12) ? w.said : '';
}

/* Everything again every 10 minutes, or in a minute if something is missing or the maps are from different outlooks. */
let stormTimer = 0, stormsAt = 0;
async function refreshStorms() {
  clearTimeout(stormTimer); stormsAt = Date.now();
  if (!states) getJSON('data/states.json').then(s => { states = Object.fromEntries(Object.entries(s).map(([k, rings]) => [k, rings.map(r => [r])])); render(); }, e => console.warn('State lines failed', e));
  await Promise.all([refreshRisk(), refreshThreats(), refreshWords()]);
  const whole = states && DAYS.every((kinds, i) => live.riskAt[i] >= stormsAt && kinds.every(k => about(live.threat[i][k])?.ISSUE === about(live.risk[i])?.ISSUE));
  clearTimeout(stormTimer); stormTimer = setTimeout(refreshStorms, (whole ? 10 : 1) * REFRESH);
}
function keepStormsFresh() {
  refreshStorms();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - stormsAt > 10 * REFRESH) refreshStorms(); });
}

/* ---------- where the town sits on a map ---------- */
function sitsWhere(p, fs, t, k) {
  const word = KINDS[k].area, areas = fs.filter(f => pctOf(f)), more = areas.filter(f => pctOf(f) > t.pct);
  if (!areas.length) return `There's no ${word} area anywhere in the country on this map.`;
  const here = t.pct ? `${t.part ? `Part of ${p.mid}` : p.name} is in the ${t.pct}% area.` : `${p.name} is outside the ${word} areas on this map.`;
  if (!more.length) return `${here} That's the highest on this map.`;
  const e = more.map(f => ({ n: pctOf(f), ...edgeFrom(p.c, f.geometry) })).sort((a, b) => a.d - b.d || a.n - b.n)[0];
  if (e.d > 250) return here;
  return `${here} ${t.pct ? 'A higher area' : 'The closest'}, ${e.n}%, ${e.d < 3 ? `is right next to it, to the ${e.way}` : `is about ${mi(e.d)} ${e.way}`}.`;
}

/* The same sentence for the risk map, with the level's name instead of a percentage. */
function sitsLevel(p, fs, r) {
  const n = r?.n || 0, own = n && fs.find(f => LEVELS[f.properties.LABEL][0] === n), more = fs.filter(f => LEVELS[f.properties.LABEL][0] > n);
  if (!fs.length) return 'There\'s no severe risk area anywhere in the country on this map.';
  const here = n ? `${own && cover(p, own.geometry) === 1 ? `Part of ${p.mid}` : p.name} is in the ${r.name} area.` : `${p.name} is outside the severe risk areas on this map.`;
  if (!more.length) return `${here} That's the highest on this map.`;
  const e = more.map(f => ({ n: LEVELS[f.properties.LABEL], ...edgeFrom(p.c, f.geometry) })).sort((a, b) => a.d - b.d || a.n[0] - b.n[0])[0];
  if (e.d > 250) return here;
  return `${here} ${n ? 'A higher area' : 'The closest'}, ${e.n[1]}, ${e.d < 3 ? `is right next to it, to the ${e.way}` : `is about ${mi(e.d)} ${e.way}`}.`;
}

/* What the number or level means for this town. Levels are explained in the Storm Prediction Center's own words. */
function means(p, k, x, r) {
  const b = el('b', { textContent: 'What this means: ' });
  if (k === 'cat') return r ? el('p', { className: 'means' }, b, el('q', { textContent: SAYS[r.n] })) : '';
  const { what, area } = KINDS[k];
  if (!x.n) return el('p', { className: 'means' }, b, `No Risk. The Storm Prediction Center hasn't drawn a ${area} risk area for ${p.mid} that day.`);
  return el('p', { className: 'means' }, b, `Within 25 miles of ${x.t.part ? `that part of ${p.mid}` : p.mid}, there is a ${x.n}% chance of ${what}.`);
}

/* ---------- the storm maps ---------- */
/* Alabama and its neighbors, in the Storm Prediction Center's own colors, with county lines, the big cities and a label on every area.
   VIEW is the part of the map that's drawn. The live map uses it too, to step back far enough. */
const VIEW = { w: -90.1, e: -83.3, s: 29.95, n: 35.75, x: 84.2, y: 100 };
const WIDE = (VIEW.e - VIEW.w) * VIEW.x, TALL = (VIEW.n - VIEW.s) * VIEW.y;
const px = ([x, y]) => [(x - VIEW.w) * VIEW.x, (VIEW.n - y) * VIEW.y];
const color = (c, other) => /^#[0-9a-f]{6}$/i.test(c) ? c : other;
const dot = p => px(p).map(n => Math.round(n * 2) / 2).join();
const path = polys => polys.map(p => p.map(r => { let last = ''; return `M${r.map(dot).filter(q => q !== last && (last = q)).join('L')}Z`; }).join('')).join('');
function sv(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
/* The land is the same on every map, so it's drawn once and each map points to it. */
function ground() {
  if ($('ground')) return;
  const next = Object.entries(states).filter(([s]) => s !== 'AL').map(([, p]) => path(p)).join(''), all = counties.features.map(f => path(f.geometry.coordinates)).join('');
  /* The state's edge is every bit of county line with a county on only one side. Neighbors don't always share the same points, so look just past both sides. */
  const boxes = counties.features.map(f => { const ps = f.geometry.coordinates, q = ps.flat(2), xs = q.map(p => p[0]), ys = q.map(p => p[1]); return { ps, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  const land = (x, y) => { const p = [VIEW.w + x / VIEW.x, VIEW.n - y / VIEW.y]; return boxes.some(({ ps, b }) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3] && inPolys(p, ps)); };
  const sides = new Map();
  for (const f of counties.features) for (const p of f.geometry.coordinates) for (const r of p) for (let i = 1; i < r.length; i++) {
    const a = dot(r[i - 1]), b = dot(r[i]), k = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (a !== b) sides.set(k, (sides.get(k) || 0) + 1);
  }
  const edge = [...sides].filter(x => x[1] === 1).map(x => x[0].split(' ')).filter(([a, b]) => {
    const [x1, y1] = a.split(',').map(Number), [x2, y2] = b.split(',').map(Number), n = Math.hypot(x2 - x1, y2 - y1), ox = (y2 - y1) / n * 1.6, oy = (x1 - x2) / n * 1.6, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return !(land(mx + ox, my + oy) && land(mx - ox, my - oy));
  }).map(([a, b]) => `M${a}L${b}`).join('');
  document.body.append(sv('svg', { id: 'ground', width: 0, height: 0, 'aria-hidden': 'true' }, sv('defs', {}, sv('path', { id: 'g-next', d: next }), sv('path', { id: 'g-al', d: all }), sv('path', { id: 'g-edge', d: edge }))));
}
const pen = document.createElement('canvas').getContext('2d');
const PLAN = 400; /* about how wide a map is on screen, so the words on it come out at a readable size */
/* One map: k is cat or a threat, fs its areas, r the town's risk, says the sentence under it. */
function stormMap(p, k, fs, r, says, j) {
  ground();
  const u = WIDE / PLAN, cat = k === 'cat', size = f => cat ? LEVELS[f.properties.LABEL][0] : pctOf(f), fam = getComputedStyle(document.body).fontFamily, use = (id, cls, wide) => sv('use', { href: `#${id}`, class: cls, ...(wide ? { 'stroke-width': wide * u } : {}) });
  const areas = fs.filter(size).sort((a, b) => size(a) - size(b)), stripes = cat ? [] : fs.filter(bigOf), id = `st-${k}${j}`;
  const svg = sv('svg', { viewBox: `0 0 ${WIDE.toFixed(0)} ${TALL.toFixed(0)}`, class: 'storm', role: 'img', 'aria-label': `${cat ? 'Storm risk' : KINDS[k].name} map. ${says}` });
  svg.append(sv('defs', {}, sv('pattern', { id, width: 7 * u, height: 7 * u, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('path', { d: `M0,0V${7 * u}`, stroke: '#111', 'stroke-width': 1.7 * u, 'stroke-opacity': .5 }))), use('g-next', 'land'), use('g-al', 'al'));
  for (const f of areas) svg.append(sv('path', { d: path(polysOf(f.geometry)), class: 'area', fill: cat ? COLORS[size(f)] : color(f.properties.fill, '#c5a392'), 'fill-rule': 'evenodd', stroke: cat ? '#3c4552' : color(f.properties.stroke, '#8b4726'), 'stroke-width': 2 * u }));
  for (const f of stripes) svg.append(sv('path', { d: path(polysOf(f.geometry)), fill: `url(#${id})`, 'fill-rule': 'evenodd' }));
  svg.append(use('g-al', 'co', .8), use('g-next', 'st', 1.2), use('g-edge', 'edge', 2.8), sv('path', { d: p.co.map(c => path(counties.byId[c].geometry.coordinates)).join(''), class: 'home', 'stroke-width': 2.2 * u }));
  /* Names go on in order of need: the town, then each area, then the big cities wherever there's room left. */
  const taken = [], hits = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]), fits = b => b[0] > 2 * u && b[2] < WIDE - 2 * u && b[1] > 2 * u && b[3] < TALL - 2 * u;
  const wide = (t, s, w = 800) => { pen.font = `${w} ${s}px ${fam}`; return pen.measureText(t).width; };
  const [cx, cy] = px(p.c), name = p.town ? shortName(p.name) : 'You', s = 15 * u, w = wide(name, s) + 14 * u, h = 24 * u, gap = 11 * u, mid = Math.min(WIDE - w - 3 * u, Math.max(3 * u, cx - w / 2));
  const spots = [[cx + gap, cy - h / 2], [cx - gap - w, cy - h / 2], [mid, cy - gap - h], [mid, cy + gap]].map(([a, b]) => [a, b, a + w, b + h]), me = spots.find(fits) || spots[2];
  taken.push(me, [cx - 9 * u, cy - 9 * u, cx + 9 * u, cy + 9 * u]);
  /* The cities' dots, so an area's label never covers one. A dot already under the town's name is left out. */
  const cities = CITIES.filter(c => c[0] !== name).map(([c, a, b]) => { const [x, y] = px([a, b]); return { c, x, y, b: [x - 4 * u, y - 4 * u, x + 4 * u, y + 4 * u] }; }).filter(c => !hits(c.b));
  taken.push(...cities.map(c => c.b));
  /* A clear spot for each area's label: the point deepest inside its own band. */
  const pts = [];
  for (let a = VIEW.w + .2; a < VIEW.e - .1; a += .27) for (let b = VIEW.s + .15; b < VIEW.n - .1; b += .27) { const [x, y] = px([a, b]); pts.push({ x, y, n: Math.max(0, ...areas.filter(f => inPolys([a, b], polysOf(f.geometry))).map(size)) }); }
  for (const n of [...new Set(pts.map(q => q.n))].filter(Boolean).sort((a, b) => b - a)) {
    const t = cat ? Object.values(LEVELS)[n - 1][1] : `${n}%`, fs = 14 * u, bw = wide(t, fs) + 12 * u, bh = 22 * u;
    const best = pts.filter(q => q.n === n).map(q => ({ ...q, b: [q.x - bw / 2, q.y - bh / 2, q.x + bw / 2, q.y + bh / 2] })).filter(q => fits(q.b) && !hits(q.b)).map(q => ({ ...q, r: Math.min(q.x, WIDE - q.x, q.y, TALL - q.y, ...pts.filter(z => z.n !== n).map(z => Math.hypot(z.x - q.x, (z.y - q.y) * 1.3))) })).sort((a, b) => b.r - a.r)[0];
    if (!best || best.r < 14) continue;
    taken.push(best.b);
    svg.append(sv('rect', { x: best.b[0], y: best.b[1], width: bw, height: bh, rx: 3 * u, class: 'plate' }), sv('text', { x: best.x, y: best.y + fs * .36, class: 'pct', 'font-size': fs }, t));
  }
  for (const { c, x, y } of cities) {
    const fs = 12.5 * u, cw = wide(c, fs, 600) + 4 * u, at = [[x + 5 * u, y - 8 * u, x + 5 * u + cw, y + 8 * u], [x - 5 * u - cw, y - 8 * u, x - 5 * u, y + 8 * u]].find(q => fits(q) && !hits(q));
    if (!at) continue;
    taken.push(at);
    svg.append(sv('circle', { cx: x, cy: y, r: 2.8 * u, class: 'dot' }), sv('text', { x: at[0] + 2 * u, y: y + fs * .35, class: 'city', 'font-size': fs, 'stroke-width': 3 * u }, c));
  }
  svg.append(sv('circle', { cx, cy, r: 6.5 * u, class: 'pin', 'stroke-width': 2.5 * u }), sv('rect', { x: me[0], y: me[1], width: w, height: h, rx: 3 * u, class: 'plate mine' }), sv('text', { x: me[0] + 7 * u, y: me[1] + h / 2 + s * .35, class: 'me', 'font-size': s }, name));
  return svg;
}
/* The colors on a map, lowest to highest, with the town's own step boxed. */
function steps(k, fs, n) {
  const all = k === 'cat' ? [[0, 'No Risk', ''], ...COLORS.slice(1).map((c, i) => [i + 1, String(i + 1), c])]
    : [[0, 'No Risk', ''], ...[...new Map(fs.filter(pctOf).map(f => [pctOf(f), color(f.properties.fill, '#c5a392')]))].sort((a, b) => a[0] - b[0]).map(([p, c]) => [p, `${p}%`, c])];
  const box = el('ol', { className: `steps ${k}`, ariaLabel: 'Colors on this map' }, ...all.map(([p, t, c]) => { const li = el('li', { textContent: t, className: `${p === n ? 'here' : ''}${c ? ' on' : ''}` }); if (c) li.style.background = c; return li; }));
  return box;
}

/* ---------- the section ---------- */
/* An outlook day runs 12Z to 12Z (6 AM to 6 AM, 7 to 7 in summer). Around midnight the three maps don't all roll over together,
   so each tab looks for the map that really covers its day (j) and never assumes map 2 is tomorrow. */
function dayInfo(i) {
  const next = new Date(); next.setUTCHours(12, 0, 0, 0); if (next <= new Date()) next.setUTCDate(next.getUTCDate() + 1);
  const ends = [0, 1, 2].map(j => { const t = about(live.risk[j]); return t && Date.now() - live.riskAt[j] < FRESH ? +spcTime(t.EXPIRE) : 0; });
  const first = ends[0] > Date.now() ? ends[0] : +next, to = new Date(first + i * 24 * HOUR), j = ends.indexOf(+to), noon = new Date(to - 18 * HOUR);
  const t = j < 0 ? null : about(live.risk[j]);
  const night = !i && noon < new Date() && dayKey(noon) !== dayKey(new Date()), name = night ? 'Tonight' : dayName(noon), date = night ? `until ${fmt(to, { hour: 'numeric' })}` : dateOf(noon, 'short');
  return { j, t, to, from: new Date(to - 24 * HOUR), name, date, dated: night ? name : `${name}, ${date}`, r: t && place && riskFor(place, live.risk[j]) };
}
/* One kind of map for one day: its areas (fs), and the town's number on it (n). A null fs means it can't be checked. */
function readMap(d, k) {
  if (k === 'cat') return { fs: live.risk[d.j].filter(f => LEVELS[f.properties.LABEL]), n: d.r?.n || 0, big: 0 };
  const t = threatFor(place, d.j, k);
  return { fs: t && areasOf(d.j, k), n: t?.pct || 0, big: t?.big || 0, t };
}
const NAME = { cat: 'Storm risk', torn: 'Tornado', wind: 'Wind', hail: 'Hail', prob: 'Any severe weather' };
const phone = matchMedia('(max-width: 800px)');
let drawn = ''; /* what the section last showed */
function pickDay(i) { day = i; renderStorms(); drawRisk(); }
/* The town's number, for the chart and above each map. */
function number(k, d, x) {
  const words = t => el('strong', { className: 'words', textContent: t });
  if (!d.t || !x.fs) return words((k === 'cat' ? live.riskTried : live.threatTried) ? 'Can\'t check' : 'Checking…');
  if (k === 'cat') return x.n ? el('strong', { className: 'level' }, el('b', { textContent: d.r.name }), ' ', el('small', { textContent: `${x.n} of 5` })) : words(d.r ? 'Thunder\u00adstorm area' : 'No Risk');
  return x.n ? el('strong', { textContent: `${x.n}%` }) : words('No Risk');
}
const paint = (k, x) => { const f = x.n && k !== 'cat' && x.fs.find(f => pctOf(f) === x.n); return !x.n ? '' : k === 'cat' ? COLORS[x.n] : color(f.properties.fill, '#c5a392'); };
/* Every day across the top, every threat down the side. Day 3 has one number for all three threats. */
function chart(days) {
  const head = days.map((d, i) => {
    const b = el('button', { type: 'button', onclick: () => { pickDay(i); $('chart').querySelectorAll('thead button')[i].focus(); } }, d.name, el('small', { textContent: d.date }));
    b.setAttribute('aria-pressed', i === day);
    return el('th', { scope: 'col' }, b);
  });
  const cell = (d, i, k) => {
    const x = d.t ? readMap(d, k) : {}, c = x.fs ? paint(k, x) : '', td = el('td', { className: `${i === day ? 'on' : ''}${c ? ' lit' : ''}` }, k === 'prob' ? el('small', { className: 'any', textContent: NAME.prob }) : '', number(k, d, x));
    if (c) td.style.background = c;
    return td;
  };
  const rows = ['cat', 'torn', 'wind', 'hail'].map((k, r) => el('tr', {}, el('th', { scope: 'row', textContent: NAME[k] }), ...days.flatMap((d, i) => {
    const one = d.t && r && DAYS[d.j].includes('prob');
    if (one && r > 1) return [];
    const td = cell(d, i, one ? 'prob' : k);
    if (one) td.rowSpan = 3;
    return [td];
  })));
  return el('table', {}, el('caption', { className: 'sr', textContent: 'Storm risk and threats by day' }), el('thead', {}, el('tr', {}, el('td'), ...head)), el('tbody', {}, ...rows));
}
function card(k, d, title = KINDS[k]?.name) {
  const x = readMap(d, k), says = !x.fs ? '' : k === 'cat' ? sitsLevel(place, x.fs, d.r) : sitsWhere(place, x.fs, x.t, k);
  const note = k === 'cat' ? '' : [k === 'prob' ? 'This far out, there\'s one map for everything.' : '', x.big ? `Striped: intensity level ${x.big} of ${KINDS[k].top}.` : ''].filter(Boolean).join(' ');
  const map = x.fs && states ? el('button', { type: 'button', className: 'big', title: 'Show this on the live map', onclick: () => showThreat(k) }, stormMap(place, k, x.fs, d.r, says, d.j)) : '';
  return el('article', { className: 'card' }, el('header', {}, el('h3', { textContent: title }), number(k, d, x)), map, x.fs ? steps(k, x.fs, x.n) : '', says ? el('p', { textContent: says }) : '', x.fs ? means(place, k, x, d.r) : '', note ? el('p', { className: 'fine', textContent: note }) : '');
}
function renderStorms() {
  const days = [0, 1, 2].map(dayInfo), d = days[day], kinds = d.t ? DAYS[d.j] : [], late = !!d.t && !day && spcTime(d.t.VALID) > new Date(), said = d.t ? summaryFor(d.j) : '';
  /* The maps are a lot to draw, so only draw again when something on them changed, not every minute. */
  const now = JSON.stringify([place.name, place.c, !!place.shape, day, !!states, live.riskTried, live.threatTried, days.map(x => [x.j, x.name, x.t?.ISSUE, x.r && x.r.n, x.t && DAYS[x.j].map(k => areasOf(x.j, k) && about(live.threat[x.j][k]).ISSUE)]), said, late, dayKey(new Date())]);
  if (now === drawn) return;
  drawn = '';
  $('chart').replaceChildren(chart(days));
  $('none').hidden = !/No Risk/.test($('chart').textContent);
  $('later').hidden = !late;
  $('later').textContent = late ? `This outlook starts at ${clock(spcTime(d.t.VALID))}. Before then, go by the watches and warnings above.` : '';
  $('maps-day').replaceChildren(`${d.name}'s storm risk`, el('small', { textContent: `${fmt(new Date(d.to - 18 * HOUR), { weekday: 'long' })}, ${dateOf(new Date(d.to - 18 * HOUR))}` }));
  /* One map, since four at once confused people. The rest are a tap away. Every quote here is the Storm Prediction Center's own words. */
  const striped = kinds.some(k => areasOf(d.j, k)?.some(bigOf));
  $('maps').replaceChildren(...(d.t ? [
    card('cat', d, place.town ? shortName(place.name) : 'Your spot'),
    fold('others', kinds.length > 1 ? 'See the tornado, wind and hail maps' : 'See the severe weather map', false, el('div', { className: 'others' }, ...kinds.map(k => card(k, d)),
      striped ? el('p', { className: 'fine', textContent: 'Stripes mark their intensity levels, which show "increasing intensity of significant severe hazards, should severe hazards occur."' }) : ''))
  ] : [el('p', { textContent: live.riskTried ? 'The storm outlook for this day can\'t be checked right now.' : 'Checking the storm outlook…' })]));
  $('more').replaceChildren(...(d.t ? [
    el('p', { className: 'fine', textContent: 'The levels and percentages are the Storm Prediction Center\'s. Flooding isn\'t included in them.' }),
    fold('said', 'Read the forecaster\'s summary', false, said ? el('p', {}, el('b', { textContent: `${d.name}'s forecast, for the whole country` }), el('q', { textContent: said })) : '', el('p', {}, el('a', { href: WORDS(d.j + 1), textContent: 'Full outlook at the Storm Prediction Center' }))),
    el('p', { className: 'fine', textContent: `Storm Prediction Center outlook for ${day || late ? `${untilWord(d.from)} to ${untilWord(d.to)}` : `now until ${untilWord(d.to)}`}. Updated ${clock(spcTime(d.t.ISSUE))}${dayKey(spcTime(d.t.ISSUE)) === dayKey(new Date()) ? '' : ` ${fmt(spcTime(d.t.ISSUE), { weekday: 'long' })}, ${dateOf(spcTime(d.t.ISSUE))}`}, Central time.` })
  ] : []));
  drawn = now;
}
const untilWord = x => `${fmt(x, { hour: 'numeric' })} ${fmt(x, { weekday: 'long' })}, ${dateOf(x)}`;
