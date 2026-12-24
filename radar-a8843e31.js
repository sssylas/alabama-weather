/* Radar page. All radars blended comes as a picture from NOAA. Everything from a single radar is drawn from the Weather Service's own files by sweep.js. */
'use strict';
const NOAA = l => `https://opengeo.ncep.noaa.gov/geoserver/conus/${l}/ows`, FILES = 'https://unidata-nexrad-level3.s3.amazonaws.com/';
const STEPS = 9, MOST = 24, GAP = 7.5 * 6e4, MPH = 2.23694, OLD = 15 * 6e4;

/* ---------- colors ---------- */
/* NOAA's own colors for reflectivity. The one change: green turns straight to yellow at 40, where light becomes moderate. NOAA fades between them, which looks muddy up close. */
const RAIN = [[0, '#6f82b0'], [5, '#4a62a8'], [10, '#5fa0cf'], [15, '#56c9a8'], [20, '#36d63f'], [25, '#10c414'], [30, '#0d9a14'], [35, '#0b7412'], [39.9, '#0a560f'], [40, '#ffe600'], [45, '#f2bd1c'], [49.9, '#ff9d00'], [50, '#fb0000'], [55, '#c40808'], [59.9, '#960000'], [60, '#ffffff'], [64, '#e07cf5'], [69.9, '#ff7dff'], [70, '#a000ff'], [75, '#6500c8']];
/* Precipitation Depiction: one set of colors for each type, pale for light and strong for heavy. */
const WET = [[0, '#c9f2c4'], [5, '#b4ecae'], [15, '#6fdc6c'], [25, '#22b52c'], [39.9, '#0a5f14'], [40, '#ffe600'], [49.9, '#ff9d00'], [50, '#fb0000'], [60, '#960000'], [75, '#5e0000']];
const SNOW = [[0, '#e6f2ff'], [5, '#d3e8ff'], [15, '#94c5ff'], [25, '#4d95ff'], [35, '#2160e6'], [45, '#2a2fb8'], [60, '#2b1580'], [75, '#2b1580']];
const HAIL = [[0, '#ffd0f7'], [30, '#ff9bee'], [50, '#ff3fdc'], [65, '#b800a8'], [75, '#7d0078']];
const WIND = [[-140, '#f0a6ff'], [-110, '#8a1fc0'], [-90, '#1b2fd0'], [-70, '#25c4f0'], [-55, '#c9fbf3'], [-40, '#3dff3d'], [-20, '#00b400'], [-4, '#0b5a10'], [-1, '#6f7a70'], [1, '#7d6e70'], [4, '#6a0a0a'], [20, '#c00000'], [40, '#ff2a2a'], [55, '#ffb3cf'], [70, '#ffe08a'], [90, '#ff8a2a'], [110, '#b0480c'], [140, '#5a2408']];
const CC = [[.2, '#7a7f8c'], [.5, '#2a2f9e'], [.7, '#3f6fe0'], [.799, '#53c7f0'], [.8, '#1fae4a'], [.88, '#b7e02a'], [.93, '#ffe000'], [.969, '#ff9a1a'], [.97, '#d8381e'], [.99, '#a01020'], [1.02, '#7a0c2c'], [1.05, '#5e0a3a']];
const TOTAL = [[.1, '#8d949c'], [.5, '#5c8f96'], [1, '#00e5f0'], [1.5, '#00b4a8'], [2, '#10e010'], [3, '#1a8a1a'], [4, '#e41ae4'], [5, '#8a1f7a'], [6, '#2a2aff'], [7, '#ffee00'], [9, '#ff9a00'], [11, '#ff1a00'], [13, '#a80000'], [15, '#ffd9d9']];
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
function ramp(stops) {
  const S = stops.map(([v, c]) => [v, hex(c)]);
  return v => { if (v < S[0][0]) return null; let i = 1; while (i < S.length && v > S[i][0]) i++; if (i === S.length) return S.at(-1)[1]; const [a, A] = S[i - 1], [b, B] = S[i], t = (v - a) / (b - a); return A.map((x, k) => Math.round(x + (B[k] - x) * t)); };
}
const strip_ = (stops, lo, hi) => `linear-gradient(90deg, ${stops.filter(s => s[0] >= lo && s[0] <= hi).map(([v, c]) => `${c} ${((v - lo) / (hi - lo) * 100).toFixed(1)}%`).join(', ')})`;

/* ---------- the views ---------- */
const JET = 'https://www.noaa.gov/jetstream/', said = (q, u, who) => ({ q, u, who });
const VIEWS = {
  rain: { name: 'Reflectivity', learn: 'r-what', short: 'Reflectivity', pro: 'How hard it\u2019s falling', prod: 'N0B', scale: [RAIN, 0, 75, [[10, 'Very light'], [30, 'Light'], [43, 'Moderate', 1], [55.5, 'Heavy'], [75, 'Extreme']]], says: [said('Generally speaking, the higher the reflectivity, the heavier the precipitation. However, this is not always the case, and care must be taken not to discount lower reflectivity values in certain circumstances.', JET + 'reflectivity')], more: 'Heavy can mean heavy rain or some hail.' },
  type: { name: 'Precipitation Depiction', learn: 'r-views', short: 'Precip type', pro: 'Is it rain, snow or hail?', prod: 'N0B', site: true, kinds: [['Rain', WET], ['Snow', SNOW], ['Hail', HAIL]], says: [said('First, it uses thresholds of surface temperature and wet-bulb temperature to determine the label of \u201csnow\u201d.', 'https://vlab.noaa.gov/web/wdtd/-/surface-precipitation-type-spt-', 'the National Weather Service\u2019s training page on this type map')], more: 'The shape and strength come from this one radar. NOAA picks between rain and snow from the temperature near the ground. Seeing snow here doesn\u2019t mean it\u2019s snowing at your house, because it can dry up on the way down. NOAA has no type for sleet or freezing rain, so ice can look like rain or snow here.' },
  wind: { name: 'Velocity', learn: 'r-velocity', short: 'Velocity', pro: 'Wind toward and away from the radar', prod: 'N0G', site: true, scale: [WIND, -100, 100, [[-100, '100 mph toward'], [0, '0'], [100, '100 mph away']]], says: [said('By convention, green colors indicate winds blowing toward the radar and velocity values are negative. Red colors indicate winds blowing away from the radar and velocity values are positive.', JET + 'velocity'), said('The very bright inbound/outbound couplet is a common feature indicative of a possible tornado. We say \u201cpossible\u201d because the radar doesn\u2019t actually detect tornadoes.', JET + 'velocity')], more: 'Purple spots are places where this radar can\u2019t tell the speed.' },
  srv: { name: 'Storm Relative Velocity', learn: 'r-srv', short: 'SRV', pro: 'Wind, minus the storm\u2019s movement', prod: 'N0G', site: true, scale: [WIND, -100, 100, [[-100, '100 mph toward'], [0, '0'], [100, '100 mph away']]], says: [said('The storm relative velocity product subtracts out the fast storm motion and shows the winds relative to the storm.', JET + 'velocity'), said('The very bright inbound/outbound couplet is a common feature indicative of a possible tornado. We say \u201cpossible\u201d because the radar doesn\u2019t actually detect tornadoes.', JET + 'velocity')], more: 'Purple spots are places where this radar can\u2019t tell the speed.' },
  cc: { name: 'CC', learn: 'r-cc', short: 'CC', pro: 'How alike the shapes are', prod: 'N0C', site: true, scale: [CC, .5, 1.05, [[.5, 'Mixed shapes'], [.8, '0.80'], [.97, '0.97', 1], [1.05, 'Alike']]], says: [said('Essentially, Correlation Coefficient shows how similar the targets are that are being sampled.', JET + 'dual-polarization'), said('This drop in CC must be co-located with a strong velocity couplet in order to be classified as a tornado debris signature. If they are not co-located, then a tornado cannot be confirmed.', JET + 'dual-polarization'), said('While CC can be used to confirm a tornado, it does not predict tornadoes before they occur.', JET + 'dual-polarization')], more: 'High is all rain or all snow. Hail and rain mixed with snow are lower. Birds, bugs and smoke are the lowest. It only shows here where there\u2019s rain on the radar.' },
  total: { name: 'Rain totals', learn: 'r-views', short: 'Totals', pro: 'Estimated inches so far', prod: 'DTA', site: true, still: true, scale: [TOTAL, .1, 15, [[.1, '0.1 in.'], [2, '2', 1], [4, '4'], [6, '6'], [9, '9'], [12, '12', 1], [15, '15 in.']]], says: [said('The storm total accumulation estimation product shows the amount of precipitation that has fallen since the radar was last reset (the radar precipitation estimation products automatically reset after 1 continuous hour of no precipitation echoes being detected).', JET + 'precipitation')], more: 'It\u2019s an estimate, so a rain gauge can read more or less.' }
};
/* ---------- old storms ---------- */
/* radar.html?storm=selma opens a real storm the lessons use, from files saved in data/storms (tools/build_storms.py makes them).
   Nothing about it is live, so it has a purple bar over the map the whole time and never says "ago". */
const PAST = {
  montgomery: { name: 'A squall line over Montgomery', lesson: 'r-shapes', look: 'One long band of storms, from past Auburn down to Troy. Press Play and watch it cross Montgomery.' },
  clayton: { name: 'A bow echo at Clayton', lesson: 'r-shapes', look: 'The middle of the line gets pushed out ahead of the rest. Damaging wind hit Clayton as it went by.' },
  huntsville: { name: 'A hook near Madison', lesson: 'r-hook', look: 'A small hook curls out of the bottom left of the storm. The Weather Service found that a tornado was on the ground there.' },
  hoover: { name: 'Training storms over Hoover', lesson: 'r-flood', look: 'Heavy rain keeps crossing the same places for hours. Press Play and watch how little it moves.' },
  tuskegee: { name: 'Tuskegee, from the closest radar', lesson: 'r-miss', look: 'The Maxwell AFB radar was about 11 miles away, so it saw the lowest part of the storm in fine detail.' },
  'tuskegee-far': { name: 'Tuskegee, from a far radar', lesson: 'r-miss', look: 'The same storm at almost the same minute, seen from the Birmingham radar, about 84 miles away. The hook is gone.' },
  plantersville: { name: 'A tornado at night in Plantersville', lesson: 'r-srv', look: 'Switch between Storm Relative Velocity and CC. The couplet and the drop in CC are in the same spot.' },
  selma: { name: 'The Selma tornado', lesson: 'r-real', look: 'Switch between the four views. One spot stands out in all of them.' },
  birmingham: { name: 'Damaging wind in Birmingham', lesson: 'r-wind', look: 'The line pushes out over Mountain Brook. On Velocity, the pale colors in that spot are the strongest wind.' }
};
const ASKED = new URLSearchParams(location.search), pastId = PAST[ASKED.get('storm')] ? ASKED.get('storm') : '', past = PAST[pastId];
const longDate = d => fmt(d, { month: 'long', day: 'numeric', year: 'numeric' }), here = f => `data/storms/${pastId}/${f}`;
let ringOn = false;
/* Most storms have one picture the lesson talks about. ?at=later opens one of the others. */
const talked = () => past.d.stills[ASKED.get('at')] || past.d.stills.main;
const pastFile = f => once(f, async () => readRadar(new Uint8Array(await (await grab(here(f))).arrayBuffer())));
/* The storm's own pictures, in the same shape as the live ones, so the rest of the page doesn't need to know the difference. */
const pastFrames = v => past.d.frames.map((f, i) => ({
  t: new Date(f.t), move: v === 'srv' ? f.move : null,
  make: async () => picture(v, site, await pastFile(`${v === 'srv' ? 'wind' : v}-${i}.bin`), { move: f.move, rain: v === 'cc' ? await pastFile(`rain-${i}.bin`) : null })
}));
const RINGS = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
function pastRing() {
  const x = talked(), on = ringOn && shown === x.key, [lon, lat, km] = x.ring || [], pts = on ? Array.from({ length: 73 }, (_, i) => { const a = i * 5 * rad; return [lon + km / 111.2 / Math.cos(lat * rad) * Math.sin(a), lat + km / 111.2 * Math.cos(a)]; }) : [];
  map.getSource('ring')?.setData({ type: 'FeatureCollection', features: on ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }] : [] });
}
/* The warnings that were out at the minute of the picture on screen. */
function pastWarnings() {
  const t = +frames[shown]?.t, all = past.d.warn.filter(w => +new Date(w.a) <= t && t < +new Date(w.b)), shape = w => ({ type: 'Polygon', coordinates: [w.g] }), rank = w => RANK.indexOf(w.e);
  map.getSource('warn')?.setData({ type: 'FeatureCollection', features: [...all].sort((a, b) => rank(b) - rank(a)).map(w => ({ type: 'Feature', properties: { color: TINTS[w.e] }, geometry: shape(w) })) });
  const kinds = [...new Set(all.filter(w => inView(shape(w))).sort((a, b) => rank(a) - rank(b)).map(w => w.e))];
  $('p-warn').replaceChildren(...kinds.map(e => { const i = el('i'); i.style.borderColor = TINTS[e]; return el('li', {}, i, el('span', {}, e, el('span', { className: 'then', textContent: ' at this time' }))); }));
}
/* On a phone the storm sits below the box in the corner. */
const toStorm = (center, x, duration) => map.easeTo({ center, zoom: x.zoom - (innerWidth <= 999 ? .7 : 0), offset: innerWidth <= 999 ? [0, ($('plate').offsetTop - $('map').offsetTop + $('plate').offsetHeight) / 2] : [0, 0], duration });
function pastWords() {
  const x = talked(), day = longDate(new Date(past.d.frames[x.key].t));
  document.title = `${past.name}, ${day} | Old storm on radar`;
  $('banner').textContent = `Old storm: ${day}. Not happening now.`; $('banner').hidden = false;
  $('play').setAttribute('aria-label', 'Play the storm');
  const find = el('button', { type: 'button', className: 'main', textContent: 'Show me where', onclick: () => { ringOn = !ringOn; find.textContent = ringOn ? 'Hide the circle' : 'Show me where'; stop_(); if (ringOn) { load(x.key, turn).then(() => show(x.key), () => { }); toStorm(x.ring.slice(0, 2), x, 600); } else pastRing(); } });
  document.querySelector('.top').replaceChildren(el('h1', { textContent: past.name }), el('p', { className: 'day', textContent: day }), el('p', { textContent: past.look }), el('div', { className: 'do' }, ...(x.ring ? [find] : []), el('a', { className: 'button', href: 'basics.html#' + past.lesson, textContent: 'Back to the lesson' })));
  $('see').textContent = 'Views of this storm'; $('see').hidden = past.d.views.length < 2;
  $('views').querySelectorAll('button').forEach(b => { b.hidden = !past.d.views.includes(b.dataset.v); }); $('views').style.setProperty('--n', past.d.views.length); $('views').hidden = past.d.views.length < 2;
}
/* The other storms, under the words about the view. */
const pastMore = () => [el('h2', { textContent: 'More real storms' }), el('ul', { className: 'storms' }, ...Object.entries(PAST).filter(([k]) => k !== pastId).map(([k, p]) => el('li', {}, el('a', { href: 'radar.html?storm=' + k, textContent: p.name })))), el('p', { className: 'more' }, el('a', { href: 'radar.html', textContent: 'Go to the live radar' }))];

let view = 'rain', site = SITES[0], pickedSite = false, close = false, pickedAll = false, frames = [], shown = 0, timer = 0, turn = 0;

/* ---------- getting it ---------- */
/* With a town picked, it starts on the closest radar, which is much sharper. With no town, or if that radar is down, it's every radar blended. */
const single = () => past || VIEWS[view].site || view === 'rain' && close;
const HOLD = {}, once = (k, f) => { const all = Object.keys(HOLD); if (!HOLD[k] && all.length > 60) delete HOLD[all[0]]; return HOLD[k] ||= f().catch(e => { delete HOLD[k]; throw e; }); }; /* keeps the last 60 files, so a page left open all day doesn't fill up */
/* Phone signal is worst in a storm, so a download that fails gets one more try. */
const get_ = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} from ${u}`); return r; };
const grab = u => get_(u).catch(() => new Promise(r => setTimeout(r, 700)).then(() => get_(u)));
const BOX = innerWidth <= 800 ? [-90, 29.4, -83.4, 35.9] : [-92.6, 28.2, -80.8, 36.9], WIDE = innerWidth <= 800 ? 800 : 2000, my = y => Math.log(Math.tan(Math.PI / 4 + y * rad / 2)), R0 = 6378137, high = (b, w) => Math.round(w * (my(b[3]) - my(b[1])) / ((b[2] - b[0]) * rad));
const corners = b => [[b[0], b[3]], [b[2], b[3]], [b[2], b[1]], [b[0], b[1]]];
const noaaPic = (l, t, b = BOX, wide = WIDE) => `${NOAA(l)}?service=WMS&version=1.1.1&request=GetMap&layers=${l}&styles=&format=image/png&transparent=true&srs=EPSG:3857&width=${wide}&height=${high(b, wide)}&bbox=${[b[0] * rad * R0, my(b[1]) * R0, b[2] * rad * R0, my(b[3]) * R0]}&time=${t.toISOString()}`;
async function noaaTimes(l) {
  const x = await (await grab(`${NOAA(l)}?service=WMS&version=1.3.0&request=GetCapabilities`)).text();
  const t = /<Dimension[^>]*name="time"[^>]*>([^<]*)/.exec(x)?.[1].split(',').map(s => new Date(s.trim())).filter(d => !isNaN(d));
  if (!t?.length) throw new Error('No radar times'); return t.sort((a, b) => a - b);
}
async function fileTimes(s, p) {
  const day = d => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10).replace(/-/g, '_');
  const got = await Promise.all([1, 0].map(async d => [...(await (await grab(`${FILES}?list-type=2&prefix=${s}_${p}_${day(d)}`)).text()).matchAll(/<Key>([^<]+)/g)].map(m => m[1])));
  return got.flat().map(k => { const n = k.split('_').slice(2).map(Number); return { k, t: new Date(Date.UTC(n[0], n[1] - 1, ...n.slice(2))) }; });
}
const closestTo = (a, t, f = x => x) => a.reduce((x, y) => Math.abs(f(y) - t) < Math.abs(f(x) - t) ? y : x);
/* Nine pictures over the last hour, newest last. */
function spread(a, f) { const last = f(a.at(-1)).getTime(), out = []; for (let i = STEPS - 1; i >= 0; i--) { const x = closestTo(a, last - i * GAP, f); if (out.at(-1) !== x) out.push(x); } return out; }
const readFile = k => once(k, async () => readRadar(new Uint8Array(await (await grab(FILES + k)).arrayBuffer())));

/* ---------- drawing it ---------- */
const reach = 232, siteBox = s => { const dy = reach / 111.2, dx = dy / Math.cos(s.c[1] * rad); return [s.c[0] - dx, s.c[1] - dy, s.c[0] + dx, s.c[1] + dy]; };
/* What sweep.js needs for each view: the colors, the lowest and highest number they cover, and the lowest number worth showing. */
const PAINT = { rain: [[RAIN], 0, 80, 5], type: [[WET, SNOW, HAIL], 0, 80, 5], wind: [[WIND], -140, 140], srv: [[WIND], -140, 140], cc: [[CC], .2, 1.06, .2], total: [[TOTAL], .1, 15, .1] }, INKS = {};
const line = r => { const o = r.value(0); return [r.value(1) - o, o]; };
function picture(v, s, r, { move, rain, kind } = {}) {
  const [scales, lo, hi, floor] = PAINT[v], wide = hi - lo, mph = /wind|srv/.test(v) ? MPH : 1, [k, o] = line(r); r.table ||= sweepTable(r); if (rain) rain.table ||= sweepTable(rain);
  return { s, r, ramp: INKS[v] ||= rampRows(scales, lo, hi), scale: [k * mph / wide, (o * mph - lo) / wide], floor: floor === undefined ? undefined : (floor - lo) / wide, odd: mph !== 1, storm: v === 'srv' ? [move.mph / wide, move.from] : null, mask: rain, maskScale: rain && line(rain), kind };
}
/* NOAA's map of what's falling, matched to its seven types by color. If the colors ever change, this stops instead of guessing. */
const KINDS = [['#0450a4', 1], ['#6effff', 1], ['#ff3232', 1], ['#00f900', 1], ['#009700', 1], ['#c8c8c8', 2], ['#960096', 3]].map(([c, k]) => [...hex(c), k]);
async function kindAt(s, t) {
  const box = siteBox(s), w = 900, h = high(box, w), b = await (await grab(noaaPic('conus_pcpn_typ', t, box, w))).blob(), i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, w, h).data, px = new Uint8Array(w * h); let seen = 0, odd = 0;
  for (let n = 0; n < px.length; n++) { const j = n * 4; if (d[j + 3] < 200) continue; seen++; const k = KINDS.find(c => Math.abs(c[0] - d[j]) + Math.abs(c[1] - d[j + 1]) + Math.abs(c[2] - d[j + 2]) < 24); if (k) px[n] = k[3]; else odd++; }
  if (odd > 50 && odd > seen * .02) throw new Error('New colors on the type map');
  /* Its squares are bigger than the radar's own detail, so each type reaches one square past its edge. */
  for (let pass = 0; pass < 3; pass++) { const old = px.slice(); for (let n = w; n < px.length - w; n++) if (!old[n]) px[n] = old[n - 1] || old[n + 1] || old[n - w] || old[n + w]; }
  return { px, w, h, box };
}

/* ---------- one view's pictures ---------- */
async function plan(v, s, b = BOX) {
  if (past) return pastFrames(v);
  if (v === 'rain' && !close) return spread(await noaaTimes('conus_bref_qcd'), x => x).map(t => ({ t, box: b, make: async () => { const u = noaaPic('conus_bref_qcd', t, b); await new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = ok; i.onerror = () => no(new Error('No picture')); i.src = u; }); return u; } }));
  const V = VIEWS[v], [fs, rs, ks] = await Promise.all([fileTimes(s.id, V.prod), v === 'cc' ? fileTimes(s.id, 'N0B') : v === 'srv' ? fileTimes(s.id, 'N0S') : null, v === 'type' ? noaaTimes('conus_pcpn_typ') : null]); if (!fs.length || rs && !rs.length) throw new Error('No radar files');
  return (V.still ? [fs.at(-1)] : spread(fs, x => x.t)).map(f => {
    const o = { t: f.t }, with_ = rs && closestTo(rs, f.t, x => x.t).k;
    o.make = async () => {
      const [r, rain, move, kind] = await Promise.all([readFile(f.k), v === 'cc' ? readFile(with_) : null, v === 'srv' ? once('move' + with_, async () => stormMotion(new Uint8Array(await (await grab(FILES + with_)).arrayBuffer()))) : null, ks ? once('kind' + s.id + +f.t, () => kindAt(s, closestTo(ks, f.t))) : null]);
      o.move = move; o.since = r.since; return picture(v, s, r, { move, rain, kind });
    }; return o;
  });
}
/* A picture is either an address (all radars blended) or numbers for sweep.js to draw. */
async function load(i, my_) {
  const f = frames[i]; f.url ||= f.make(); let url; try { url = await f.url; } catch (e) { f.url = null; throw e; } if (my_ !== turn) return;
  if (typeof url !== 'string') { f.pic = url; return; }
  if (!map.getSource('r' + i)) { map.addSource('r' + i, { type: 'image', url, coordinates: corners(f.box) }); map.addLayer({ id: 'r' + i, type: 'raster', source: 'r' + i, paint: { 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 }, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, UNDER); }
}
function show(i) {
  shown = i; frames.forEach((_, k) => { if (map.getLayer('r' + k)) map.setPaintProperty('r' + k, 'raster-opacity', k === i ? 1 : 0); }); Sweep.use(frames[i].pic || null);
  $('at').max = Math.max(1, frames.length - 1); $('at').value = i; $('at-text').textContent = clock(frames[i].t); tell(); if (past) { pastWarnings(); pastRing(); }
}
function clearFrames() { stop_(); for (let i = 0; i < MOST; i++) if (map.getLayer('r' + i)) { map.removeLayer('r' + i); map.removeSource('r' + i); } frames = []; if (Sweep.ok) Sweep.clear(); }
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'just now' : `${m} minute${m === 1 ? '' : 's'} ago`; };
function tell(problem) {
  const V = VIEWS[view], f = frames[shown], w = $('p-when'); $('p-name').textContent = V.name; $('p-what').textContent = V.pro;
  if (past) { $('p-from').textContent = `${site.name} radar`; w.textContent = problem || (f ? `${longDate(f.t)}, ${clock(f.t)}` : 'Getting the radar'); w.className = problem ? 'old' : ''; return; }
  $('p-from').textContent = single() ? `${site.name} radar${place ? `, ${mi(miles(site.c, place.c))} from ${place.mid}` : ''}` : 'All radars blended';
  const old = f && shown === frames.length - 1 && Date.now() - f.t > OLD; w.className = problem || old ? 'old' : '';
  w.textContent = problem || (f ? old ? `This radar is ${ago(f.t).replace(' ago', ' old')}` : `${clock(f.t)}, ${ago(f.t)}` : 'Getting the radar');
}
/* A quiet refresh gets the new picture ready first, so the map never goes blank while someone is looking at it. */
async function start_(quiet) {
  if (!ready || past && !past.d) return; const mine_ = quiet ? turn : ++turn, stay = past && (frames.length ? shown : talked().key); if (!quiet) { clearFrames(); dress(); tell(); }
  try {
    const got = await plan(view, site); if (mine_ !== turn) return;
    if (automatic() && Date.now() - got.at(-1).t > OLD * 1.5) { blend('is running behind'); return; }
    if (quiet) { const n = got.at(-1); if (+n.t === +frames.at(-1)?.t) { tell(); return; } n.url = n.make(); await n.url; if (mine_ !== turn || timer || shown !== frames.length - 1) return; clearFrames(); }
    frames = got; const i = stay ?? frames.length - 1; if (past) { shown = i; tell(); } await load(i, mine_); if (mine_ !== turn) return; show(i);
    if (frames[i].since) { $('since').textContent = `Rain since ${until(frames[i].since)}`; }
    if (frames[i].move) { const m = frames[i].move; $('moving').textContent = m.mph < 3 ? 'The Weather Service lists no storm movement right now, so this looks the same as Velocity.' : `The Weather Service ${past ? 'had' : 'has'} these storms moving ${COMPASS[Math.round((m.from + 180) / 45) % 8]} at about ${Math.round(m.mph / 5) * 5} mph.`; }
    live.radar = view;
  } catch (e) { console.warn('Radar failed', e); if (quiet) { if (mine_ === turn) tell(); return; } if (mine_ === turn && automatic()) { blend('won\u2019t load right now'); return; } if (mine_ === turn) { tell('This radar won\u2019t load right now'); live.radar = 'failed'; } }
}
/* The closest radar was our choice, not theirs. If it's down, show every radar blended and say so. */
const automatic = () => !past && view === 'rain' && close && !pickedSite;
function blend(why) { close = false; $('note').textContent = `The ${site.name} radar ${why}, so this is all radars blended.`; start_(); }
function stop_() { clearTimeout(timer); timer = 0; $('play').classList.remove('on'); $('play').setAttribute('aria-label', past ? 'Play the storm' : 'Play the last hour'); $('play-text').textContent = 'Play'; }
async function play_() {
  if (timer) { stop_(); return; } const mine_ = turn; if (frames.length < 2) return; timer = -1; $('play').classList.add('on'); $('play').setAttribute('aria-label', 'Pause'); $('play-text').textContent = 'Pause';
  let n = 0; $('at-text').textContent = 'Loading'; const kept = await Promise.all(frames.map((_, i) => load(i, mine_).then(() => { n++; return true; }, () => false))); if (mine_ !== turn || !timer) return; if (n < 2) { stop_(); show(shown); return; }
  const step = () => { let i = shown; do i = (i + 1) % frames.length; while (!kept[i]); show(i); timer = setTimeout(step, i === frames.length - 1 ? 1500 : 420); }; step();
}

/* ---------- the words and the key ---------- */
function dress() {
  const V = VIEWS[view], box = $('scale'); $('loop').hidden = !!V.still; $('since').hidden = !V.still; $('since').textContent = '';
  document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
  if (V.kinds) box.replaceChildren(el('div', { className: 'kinds' }, ...V.kinds.map(([n, s]) => { const i = el('i'); i.style.background = strip_(s, 5, 60); return el('div', {}, i, el('b', { textContent: n })); })), el('p', { textContent: 'This is up in the air. It can dry up before it lands.' }));
  else { const [s, lo, hi, marks] = V.scale, b = el('div', { className: 'bar' }), ol = el('ol'); b.style.background = strip_(s, lo, hi); for (const [v, t, extra] of marks) { const li = el('li', { textContent: t, className: extra ? 'extra' : '' }); li.style.left = (v - lo) / (hi - lo) * 100 + '%'; ol.append(li); } box.replaceChildren(b, ol); }
  $('read').replaceChildren(el('h2', { textContent: `Reading ${/^(CC|Storm)/.test(V.name) ? V.name : V.name.toLowerCase()}` }), ...V.says.map(x => el('blockquote', {}, el('p', { textContent: x.q }))), ...(view === 'srv' ? [el('p', { id: 'moving' })] : []), el('p', { textContent: V.more }), ...(V.says.length ? [el('p', { className: 'fine' }, V.says.length > 1 ? 'Quotes: ' : 'Quote: ', el('a', { href: V.says[0].u, textContent: V.says[0].who || 'JetStream, the National Weather Service\u2019s online weather school' }), '.')] : []), el('p', { className: 'more' }, el('a', { href: 'basics.html#' + V.learn, textContent: 'Learn to read radar, step by step' })), ...(past ? pastMore() : []));
  radars();
}
/* Which radar is on, and which one is closest to the town. */
function radars() {
  if (past) return; const by = place && nearest();
  $('pick-name').textContent = single() ? site.name : 'All radars';
  for (const d of dots) { const b = d.getElement(); b.setAttribute('aria-pressed', single() && d.s === site); b.classList.toggle('by', d.s === by); b.querySelector('small').textContent = d.s === by ? 'closest' : ''; b.setAttribute('aria-label', `Use the ${d.s.name} radar${d.s === by ? `, the closest to ${place.mid}` : ''}`); }
  $('all').hidden = view !== 'rain';
  map?.getSource('spot')?.setData({ type: 'FeatureCollection', features: single() ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: site.c } }] : [] });
}
/* The radars stay off the map until someone asks for them. Picking one puts the map back where it was. */
let cameFrom = null;
function picking(on) {
  if (on === !!cameFrom) return; for (const d of dots) on ? d.addTo(map) : d.remove(); $('picker').hidden = !on; $('mapwrap').classList.toggle('picking', on); $('pick').setAttribute('aria-expanded', on); moved = true; const was = { center: map.getCenter(), zoom: map.getZoom() };
  document.body.classList.toggle('choosing', on); if (on) document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); fit(); map.resize();
  if (on) { cameFrom = was; const x = SITES.map(s => s.c[0]), y = SITES.map(s => s.c[1]), side = innerWidth <= 999 ? 84 : 110; map.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: { top: 90, bottom: 40, left: side, right: side }, duration: 500 }); }
  else { map.easeTo({ ...cameFrom, duration: 500 }); cameFrom = null; }
}
function pickAll() { close = false; pickedAll = true; pickedSite = false; $('note').textContent = ''; start_(); }
const nearest = () => place ? SITES.reduce((a, b) => miles(b.c, place.c) < miles(a.c, place.c) ? b : a) : SITES[0];
function useSite(s, byHand) {
  site = s; if (byHand && view === 'rain') close = true; pickedSite = byHand; $('note').textContent = ''; const back = cameFrom; if (back) picking(false); start_();
  if (back) $('pick').focus({ preventScroll: true });
  /* If the radar can't see the part of the map that's showing, go to the radar. */
  if (byHand && miles(s.c, back ? back.center.toArray() : map.getCenter().toArray()) > 125) { moved = true; map.easeTo({ center: s.c, zoom: Math.min(back ? back.zoom : map.getZoom(), 7.5), duration: 500 }); }
}
function useView(v) { view = v; start_(); }

/* ---------- the map ---------- */
let UNDER = '', dots = [];
const TINTS = { 'Tornado Warning': '#ff2020', 'Extreme Wind Warning': '#ff2020', 'Severe Thunderstorm Warning': '#ffd400', 'Flash Flood Warning': '#19e06a' };
function night() {
  const L = map.getStyle().layers; UNDER = L.find(l => l.type === 'symbol').id;
  for (const l of L) {
    if (l.type === 'background') map.setPaintProperty(l.id, 'background-color', '#0a111d');
    else if (l.id === 'water') map.setPaintProperty(l.id, 'fill-color', '#02060d');
    else if (l.type === 'fill') map.setLayoutProperty(l.id, 'visibility', 'none');
    else if (/^highway_(motorway|major)_(casing|subtle)$/.test(l.id) || /railway|taxiway|runway|outline/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none');
    else if (/^(highway|tunnel|road|waterway)/.test(l.id) && l.type === 'line') map.setPaintProperty(l.id, 'line-color', '#2a3850');
    else if (l.id === 'highway_ref' || l.id === 'place_state' || l.id === 'water_name') map.setLayoutProperty(l.id, 'visibility', 'none');
  }
  /* The interstates and county lines go over the radar, so you can still find yourself. */
  if (map.getLayer('highway_motorway_inner')) { map.moveLayer('highway_motorway_inner', UNDER); map.setPaintProperty('highway_motorway_inner', 'line-color', 'rgba(20,28,44,.55)'); }
}
function build() {
  if (!ready || !counties || past && !past.d || map.getSource('county')) return; night();
  map.addSource('county', { type: 'geojson', data: counties }); map.addSource('warn', { type: 'geojson', data: empty });
  map.addLayer({ id: 'county-line', type: 'line', source: 'county', paint: { 'line-color': '#fff', 'line-opacity': .5, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .8, 11, 1.8] } }, UNDER);
  for (const l of ['boundary_state']) if (map.getLayer(l)) { map.setPaintProperty(l, 'line-color', '#fff'); map.setPaintProperty(l, 'line-opacity', .9); map.setPaintProperty(l, 'line-width', 2); }
  map.addLayer({ id: 'warn-edge', type: 'line', source: 'warn', layout: { 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 6 } }, UNDER);
  map.addLayer({ id: 'warn-line', type: 'line', source: 'warn', layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3.2 } }, UNDER);
  UNDER = map.getLayer('highway_motorway_inner') ? 'highway_motorway_inner' : 'county-line';
  map.addLayer(Sweep, UNDER);
  /* A phone can take the graphics card away from a page in the background. The map brings back its own layers, but not this one. */
  map.on('webglcontextrestored', () => map.once('styledata', () => { if (!map.getLayer('sweep')) map.addLayer(Sweep, UNDER); }));
  map.addSource('spot', { type: 'geojson', data: empty }); map.addLayer({ id: 'spot', type: 'circle', source: 'spot', paint: { 'circle-radius': 4.5, 'circle-color': '#fff', 'circle-stroke-color': '#101a2c', 'circle-stroke-width': 2.5 } });
  dots = (past ? [] : SITES).map(s => { const b = el('button', { type: 'button', className: 'site-dot', title: `Use the ${s.name} radar (${s.id})`, onclick: e => { e.stopPropagation(); useSite(s, true); } }, el('span', { textContent: s.name }), el('small')); const m = new maplibregl.Marker({ element: b }).setLngLat(s.c); m.s = s; return m; });
  if (!past) map.on('moveend', drawWarnings); else { map.on('moveend', pastWarnings); map.addSource('ring', RINGS); map.addLayer({ id: 'ring-edge', type: 'line', source: 'ring', paint: { 'line-color': '#101a2c', 'line-width': 9 } }); map.addLayer({ id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': '#fff', 'line-width': 4 } }); } map.on('movestart', e => { if (e.originalEvent) moved = true; });
  drawWarnings(); aim(true); start_();
  /* The map credits fold into their (i) button on a phone, so they don't cover the storms. */
  if (innerWidth <= 999) setTimeout(() => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000);
}
/* The box says first whether the town itself is warned. Then it lists only the warnings on the part of the map that's showing, and where they are.
   A plain list of every warning in the state sat here once, right by the town's name, and read like they were all for the town. */
function drawWarnings() {
  if (past) return;
  const fresh = Date.now() - live.alertsAt < STALE, all = fresh ? current().filter(a => a.geometry && TINTS[a.properties.event]) : [], rank = a => RANK.indexOf(a.properties.event), here = $('p-here');
  const hits = fresh && place?.looked ? alertsFor(place) : [], kinds = re => [...new Set(hits.map(x => x.a.properties.event).filter(e => re.test(e)))], warned = kinds(/ Warning$/), watch = kinds(/(Tornado|Thunderstorm|Flood) Watch$/), town = place && shortName(place.name);
  const box = e => { const i = el('i'); i.style.borderColor = TINTS[e]; return TINTS[e] ? i : ''; };
  const lines = warned.length ? warned.map(e => [box(e), `${e} for ${hits.filter(x => x.a.properties.event === e).every(x => x.part) ? 'part of ' : ''}${town}`]) : [['', !live.tried ? '' : !fresh ? 'Warnings can\u2019t be checked right now' : !place?.looked ? '' : `No warnings for ${town} right now${watch.length ? `, but there\u2019s a ${list(watch)}` : ''}`]];
  if (here.textContent !== lines.map(x => x[1]).join('')) here.replaceChildren(...lines.map(x => el('span', {}, x[0], el('span', { textContent: x[1] }))));
  here.hidden = !here.textContent; here.className = warned.length ? 'warned' : live.tried && !fresh ? 'old' : '';
  if (!map?.getSource('warn')) return;
  map.getSource('warn').setData({ type: 'FeatureCollection', features: [...all].sort((a, b) => rank(b) - rank(a)).map(a => ({ type: 'Feature', properties: { color: TINTS[a.properties.event] }, geometry: a.geometry })) });
  const seen = all.filter(a => !warned.includes(a.properties.event) && inView(a.geometry));
  $('p-warn').replaceChildren(...RANK.map(e => [e, seen.filter(a => a.properties.event === e)]).filter(x => x[1].length).map(([e, as]) => el('li', {}, box(e), el('span', {}, el('b', { textContent: e }), ` ${whereIn(as)}`))));
  /* The box grows with more warnings. If it now covers the pin, and nobody has moved the map, slide the map down. */
  if (place && !moved && !map.isMoving()) { const { x, y } = map.project(place.c); if (y > 0 && y < pinLow() - 1 && x < $('plate').offsetLeft + $('plate').offsetWidth + 14) aim(true); }
}
/* On a phone the pin sits below the box in the corner. A pin is 41 pixels tall. */
let moved = false;
const pinLow = () => innerWidth <= 999 ? Math.min($('map').clientHeight - 24, $('plate').offsetTop + $('plate').offsetHeight + 46) : 0;
function aim(fast) { moved = false; if (past) { const x = talked(); toStorm(x.c, x, 0); return; } if (place) { setPin(place.c); map.easeTo({ center: place.c, zoom: innerWidth <= 999 ? 7.1 : 7.9, offset: innerWidth <= 999 ? [0, Math.max(48, pinLow() - $('map').clientHeight / 2)] : [0, 0], duration: fast ? 0 : 900 }); } else map.fitBounds(BOUNDS, { padding: 24, duration: 0 }); }
function onAlerts() { drawWarnings(); strip(); }
function onRisk() { }
function chooseTown(t) {
  const p = place = asPlace(t); if (past) { outline(p).then(() => { p.looked = true; strip(); }); nameIn(place.mid); return; } /* only for the red strip, if a real warning comes out */
  nameIn(place.mid); $('note').textContent = ''; remember(t.s); if (!pickedSite) { site = nearest(); if (!pickedAll) close = true; } onAlerts(); if (map?.getSource('county')) { aim(); start_(); }
  /* A warning can cover part of a town and miss its center, so the town's outline decides. Until it loads, the box doesn't say either way. */
  outline(p).then(ok => { p.looked = true; if (p !== place) return; if (!ok) $('note').textContent = `The outline for ${p.name} didn\u2019t load, so only its center is being checked.`; onAlerts(); });
}

$('views').append(...Object.entries(VIEWS).map(([k, V]) => { const i = el('i'), b = el('button', { type: 'button', onclick: () => useView(k) }, i, el('b', {}, el('span', { className: 'long', textContent: V.name, style: 'font:inherit;color:inherit' }), el('span', { className: 'short', textContent: V.short, style: 'font:inherit;color:inherit' })), el('span', { textContent: V.pro })); b.dataset.v = k; i.style.setProperty('--sw', V.kinds ? 'linear-gradient(90deg, #22b52c 33%, #4d95ff 33% 67%, #ff3fdc 67%)' : strip_(V.scale[0], V.scale[1], V.scale[2])); return b; }));
$('play').onclick = play_;
$('pick').onclick = () => { if (map?.getSource('spot')) picking(!cameFrom); }; $('all').onclick = () => { picking(false); pickAll(); }; $('nevermind').onclick = () => { picking(false); $('pick').focus(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && cameFrom) picking(false); });
$('at').oninput = async e => { const i = +e.target.value, mine_ = turn; stop_(); if (!frames[i]) return; $('at-text').textContent = clock(frames[i].t); try { await load(i, mine_); if (mine_ === turn && +$('at').value === i) show(i); } catch { } };
/* On an old storm, the bar goes back to the live radar for the town you pick. */
setupSearch(); if (past) onPick = t => { location.href = `radar.html?town=${t.s}`; };
/* On a phone the map takes what's left between the two choices on top and the buttons at the bottom. */
const tabs = document.querySelector('.site nav');
const fit = () => document.body.style.setProperty('--used', `${Math.ceil($('mapwrap').getBoundingClientRect().top + scrollY + $('views').offsetHeight + (getComputedStyle(tabs).position === 'fixed' ? tabs.offsetHeight : 0))}px`);
const sized = new ResizeObserver(() => requestAnimationFrame(() => { fit(); map?.resize(); })); for (const s of ['#strip', '.top', '#views']) sized.observe(document.querySelector(s)); addEventListener('resize', fit); fit();
(async () => {
  const asked = ASKED.get('view'); close = ASKED.has('close'); if (VIEWS[asked]) view = asked;
  if (past) {
    document.body.classList.add('past');
    try { past.d = await (await grab(here('storm.json'))).json(); } catch (e) { console.warn('Storm failed', e); $('p-when').textContent = 'This storm won\u2019t load right now'; return; }
    site = SITES.find(s => s.id === past.d.site); if (!past.d.views.includes(view)) view = 'rain'; pastWords();
  }
  dress();
  startMap(() => { }, build); map.cooperativeGestures.disable();
  if (await loadPlaces()) { const { town } = startTown(); if (town) chooseTown(town); build(); }
  keepAlertsFresh(); if (past) return;
  setInterval(() => { if (!timer && !document.hidden && shown === Math.max(0, frames.length - 1)) start_(frames.length > 0); }, 2 * 6e4);
  setInterval(() => { if (frames.length && !timer) tell(); }, 3e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && frames.length && !timer && shown === frames.length - 1) start_(true); });
})();
