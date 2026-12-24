/* PRACTICE: MADE-UP WARNINGS
   Every one is random: its shape, size, angle, kind and how close it comes to town. None of them are real.
   The Geography page uses this too.
   Uses: shared/geometry.js (polysOf, inPolys, edgesCross, cover, rad, miles, edgeFrom), shared/places.js (counties,
     countyAt). */

'use strict';

/* The kinds of practice warning: how big each one can be, and what you'd do in a real one. */
const KINDS = {
  tornado: {
    name: 'tornado warning',
    size: [0.8, 1.2],
    act: "you'd go to your safe place right then"
  },
  storm: {
    name: 'severe thunderstorm warning',
    size: [1.2, 1.7],
    act: "you'd go inside and stay away from windows"
  },
  flood: {
    name: 'flash flood warning',
    size: [0.8, 1.3],
    act: "you'd get to higher ground and stay off flooded roads"
  },
  watch: {
    name: 'tornado watch',
    act: "you'd keep your phone on and know where your safe place is"
  }
};

/* ---------- Random numbers ---------- */

/* A random number between a and b. */
const between = (a, b) => a + Math.random() * (b - a);

/* One thing from a list, at random. */
const oneOf = a => a[Math.floor(Math.random() * a.length)];

/* ---------- Drawing a shape ---------- */

/* Turns a shape by an angle. */
const turn = (pts, a) =>
  pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);

/* Outlines in miles from the middle. Storm warnings start narrow and widen the way the storm is going, usually northeast. */
function stormShape(s) {
  const len = between(20, 40) * s;
  const back = between(4.5, 8) * s;
  const front = back + between(2, 8) * s;
  const edge = way => {
    const pts = [
      [(-len / 2) * between(0.85, 1.1), way * back * between(0.8, 1.15)],
      [(len / 2) * between(0.85, 1.15), way * front * between(0.8, 1.15)]
    ];
    const t = between(0.3, 0.7);
    if (Math.random() < 0.55) {
      pts.splice(1, 0, [len * (t - 0.5), way * (back + (front - back) * t) * between(0.85, 1.25)]);
    }
    return pts;
  };
  const nose =
    Math.random() < 0.35 ? [[(len / 2) * between(1.1, 1.3), between(-0.4, 0.4) * front]] : [];
  return turn([...edge(-1), ...nose, ...edge(1).reverse()], between(-10, 65) * rad);
}

/* Flood warnings follow where the rain fell, so they're lumpier and don't point anywhere. */
function floodShape(s) {
  const n = 6 + Math.floor(Math.random() * 4);
  const wide = between(10, 20) * s;
  const tall = wide * between(0.55, 0.95);
  return turn(
    Array.from({ length: n }, (_, i) => {
      const a = ((i + between(-0.25, 0.25)) * 2 * Math.PI) / n;
      const r = between(0.75, 1.2);
      return [wide * r * Math.cos(a), tall * r * Math.sin(a)];
    }),
    between(0, 180) * rad
  );
}

/* ---------- Putting it near the town ---------- */

/* A warning that has the middle of town at least `room` miles inside it, or passes outside by `gap` miles.
   One that only clips the edge of town is never used, since "part of it" isn't a fair yes or no. */
function makeWarning(p, { kind, inside, room = 2, gap = [3, 18], scale = 1, others = [] }) {
  const kx = 69.17 * Math.cos(p.c[1] * rad);
  const ky = 69.05;
  const round = n => Math.round(n * 100) / 100;
  for (let tries = 0; tries < 1500; tries++) {
    const pts = (kind === 'flood' ? floodShape : stormShape)(between(...KINDS[kind].size) * scale);
    const xs = pts.map(q => q[0]);
    const ys = pts.map(q => q[1]);
    const pad = inside ? 0 : gap[1];
    /* Pick where town falls, then slide the shape there. */
    const x = between(Math.min(...xs) - pad, Math.max(...xs) + pad);
    const y = between(Math.min(...ys) - pad, Math.max(...ys) + pad);
    const at = (u, v) => [round(p.c[0] + (u - x) / kx), round(p.c[1] + (v - y) / ky)];
    const ring = pts.map(q => at(...q));
    const c = at(0, 0);
    const geom = { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
    if (inPolys(p.c, polysOf(geom)) !== inside) continue;
    const d = edgeFrom(p.c, geom).d;
    if (inside ? d < room : d < gap[0] || d > gap[1]) continue;
    const covers = cover(p, geom);
    if (!inside && (covers || p.shape?.some(q => q[0].some(v => edgeFrom(v, geom).d < gap[0] / 2))))
      continue;
    if (
      others.some(o => miles(o.c, c) < 45 || edgesCross(polysOf(o.geom), polysOf(geom))) ||
      !countyAt(c)
    )
      continue;
    return { kind, inside, part: covers === 1, geom, c };
  }
  return null;
}

/* A watch covers whole counties, so this one is a slanted box of them. */
function makeWatch(p, inside) {
  const nextTo = p.co.flatMap(id => counties.byId[id].properties.nb.map(x => x[0]));
  for (let tries = 0; tries < 1500; tries++) {
    const mid = [p.c[0] + between(-2, 2), p.c[1] + between(-1.7, 1.7)];
    const a = between(15, 65) * rad;
    const long = between(55, 110);
    const wide = between(28, 50);
    const kx = 69.17 * Math.cos(mid[1] * rad);
    const ids = counties.features
      .map(f => f.properties)
      .filter(({ c }) => {
        const [[u, v]] = turn([[(c[0] - mid[0]) * kx, (c[1] - mid[1]) * 69.05]], -a);
        return Math.abs(u) < long && Math.abs(v) < wide;
      })
      .map(x => x.id);
    if (ids.length < 6 || ids.length > 26) continue;
    if (
      inside
        ? !p.co.every(id => ids.includes(id))
        : p.co.some(id => ids.includes(id)) || !nextTo.some(id => ids.includes(id))
    )
      continue;
    const cs = ids.map(id => counties.byId[id].properties.c);
    return {
      kind: 'watch',
      inside,
      ids,
      geom: {
        type: 'MultiPolygon',
        coordinates: ids.flatMap(id => polysOf(counties.byId[id].geometry))
      },
      c: [0, 1].map(i => cs.reduce((s, x) => s + x[i], 0) / cs.length)
    };
  }
  return null;
}

/* ---------- One round ---------- */

/* Level 0: one warning, zoomed in. Level 1: one warning or a watch on the whole state. Level 2: three warnings at once. */
function makeRound(p, level) {
  for (let tries = 0; tries < 8; tries++) {
    const inside = Math.random() < 0.5;
    const kind = oneOf(['tornado', 'tornado', 'storm', 'flood']);
    if (level && Math.random() < (level === 1 ? 0.4 : 0.2)) {
      const w = makeWatch(p, inside);
      if (w) return { shapes: [w], right: inside ? 'yes' : 'no' };
      continue;
    }
    if (level < 2) {
      const w = makeWarning(
        p,
        level ? { kind, inside, room: 4, gap: [9, 30], scale: 1.15 } : { kind, inside }
      );
      if (w) return { shapes: [w], right: inside ? 'yes' : 'no', close: !level };
      continue;
    }
    const hit = Math.random() < 0.72;
    const shapes = [makeWarning(p, { kind, inside: hit, room: 4, gap: [10, 35], scale: 1.1 })];
    while (shapes[0] && shapes.length < 3) {
      const w = makeWarning(p, {
        kind: oneOf(['tornado', 'storm', 'flood']),
        inside: false,
        gap: [12, 320],
        others: shapes
      });
      if (!w) break;
      shapes.push(w);
    }
    if (shapes.length < 3) continue;
    /* Lettered from left to right, so the letters are easy to find. */
    shapes
      .sort((a, b) => a.c[0] - b.c[0])
      .forEach((s, i) => {
        s.letter = 'ABC'[i];
      });
    return { shapes, right: shapes.find(s => s.inside)?.letter || 'none' };
  }
  return null;
}

/* GEOGRAPHY: FACTS
   Names and sentences the lessons use. Safe to edit, as long as they stay true. */

'use strict';

/* The Weather Service offices, and the color of each one's part of the state. */
const OFFICES = {
  HUN: ['Huntsville', '#4d8fbf'],
  BMX: ['Birmingham', '#c98a2b'],
  MOB: ['Mobile', '#4f9e79'],
  TAE: ['Tallahassee, Florida', '#a86fb0']
};

/* The line under the map for each "Show" button. */
const FACTS = {
  normal: 'Zoom in to see street names. The numbers are your landmarks.',
  roads:
    'I-65 runs the length of the state, through Birmingham and Montgomery to Mobile. I-20 and I-59 cross at Birmingham. TV maps often show these roads, so learn which one is closest to you.',
  water:
    'The Tennessee River loops across the north. The Coosa and Tallapoosa meet near Montgomery to form the Alabama River. The Tombigbee runs down the west side. Everything ends at Mobile Bay.',
  parts: 'Four National Weather Service offices send warnings in Alabama. Each color is one office.'
};

/* River names, and where to write them on the map. */
const RIVERS = [
  ['Tennessee River', -87.35, 34.78],
  ['Coosa River', -86.2, 33.45],
  ['Tallapoosa River', -85.62, 33.12],
  ['Alabama River', -87.35, 32.05],
  ['Tombigbee River', -88.05, 32.3],
  ['Black Warrior River', -87.68, 32.95],
  ['Chattahoochee River', -85.1, 32.05],
  ['Mobile Bay', -87.98, 30.42]
];

/* The four steps, in order. */
const STEPS = [
  { id: 'county', tab: 'County', next: 'your town', hide: 'Hide it and let me try' },
  { id: 'town', tab: 'Town', next: 'neighbors', hide: 'Hide the town and let me try' },
  { id: 'around', tab: 'Neighbors', next: 'TV map', hide: 'Hide the names and let me try' },
  { id: 'tv', tab: 'TV map', next: 'what to remember', hide: 'Hide it and let me try' }
];

/* GEOGRAPHY: WHERE THE READER IS
   Which step they're on, what they've finished, and a few small helpers.
   Uses: shared/helpers.js (store), shared/places.js (counties, place, countyName), shared/map.js (map), facts.js
     (STEPS), questions.js (start). */

'use strict';

/* The layers that came with the street map. */
let base = [];

/* Which step is open: 0 is the first. */
let step = 0;

/* The farthest step they've unlocked. */
let reached = 0;

/* The question being asked right now, or null when nobody is being asked. */
let game = null;

/* Where to pick up a question they gave up on. */
let resume = null;

/* True if the map couldn't start on this device. */
let noMap = false;

/* True if a link asked for the practice warning. */
let wanted = false;

/* The steps they got right. */
let finished = new Set();

/* Counts every pick, so a slow download for an old town gets ignored. */
let pickNo = 0;

/* ---------- Small helpers ---------- */

/* What we know about a county: its name, neighbors and Weather Service office. */
const props = id => counties.byId[id].properties;

/* The names of the counties this town is in. */
const homes = () => place.co.map(countyName);

/* Turns a list of names and spots into something the map can draw. */
const points = fs => ({
  type: 'FeatureCollection',
  features: fs.map(([name, x, y]) => ({
    type: 'Feature',
    properties: { name },
    geometry: { type: 'Point', coordinates: [x, y] }
  }))
});

/* Every point on the edge of these counties. */
const countyPoints = ids =>
  ids.flatMap(id => counties.byId[id].geometry.coordinates.flatMap(p => p[0]));

/* A county's outline. */
const polys = id => counties.byId[id].geometry.coordinates;

/* The counties next to the town's county. */
const around = () => props(first()).nb.map(x => x[0]);

/* The town's main county. */
const first = () => place.co[0];

/* Is the screen narrow? */
const phone = matchMedia('(max-width: 999px)');

/* The link from Weather Basics goes straight to the practice warning. It never names the county. */
function startWanted() {
  if (!wanted || !place || !map?.getSource('county')) return;
  wanted = false;
  start(3, 1);
}

/* The first step they haven't finished. */
const firstLeft = () => {
  const i = STEPS.findIndex(x => !finished.has(x.id));
  return i < 0 ? STEPS.length : i;
};

/* Remembers their progress on this device. */
const save = () => store.set('path', JSON.stringify({ s: place.s, done: [...finished], reached }));

/* GEOGRAPHY: THE MAP
   Which layers show in each lesson, and how to build them.
   Uses: shared/settings.js (CITIES), shared/helpers.js ($), shared/geometry.js (miles), shared/places.js (counties,
     place), shared/map.js (map, ready, empty, still, wear, frame, setPin), facts.js (OFFICES, RIVERS), state.js
     (base, step, game, props, points, first and more), lessons.js (open), questions.js (play). */

'use strict';

/* ---------- Which layers show in each step ---------- */

/* Which of our own layers show in each view. Only the STREET views show the street map underneath. */
const MARKS = ['mark', 'mark-num', 'mark-label'];

/* Big cities. */
const CITY = ['city', 'city-label'];

/* Interstates. */
const ROAD = ['road', 'road-label'];

/* A map that looks like the ones on TV. */
const TV = ['tv-fill', 'tv-line', 'tv-label'];

/* Each view, and the layers it shows. */
const VIEWS = {
  normal: ['near', 'home', 'county-line', 'town-line', 'county-name', ...MARKS],
  roads: ['home', 'county-line', ...ROAD, ...CITY],
  water: ['home', 'county-line', 'river', 'river-label'],
  parts: ['parts', 'county-line', 'parts-label'],
  county: ['home', 'county-line', 'here', ...CITY],
  countyTry: ['tried', 'county-line', 'tried-name', ...CITY],
  townTry: ['home', 'county-line', 'here', ...ROAD, ...MARKS],
  around: ['near', 'home', 'county-line', 'county-name'],
  aroundTry: ['tried', 'home', 'county-line', 'here', 'tried-name'],
  aroundAfter: ['asked', 'home', 'county-line', 'county-name'],
  tv: ['home', 'county-line', ...ROAD, ...CITY],
  stateTry: ['county-line', ...ROAD, ...CITY],
  stateAfter: ['home', 'county-line', 'town-line', 'line', ...ROAD, ...CITY],
  tvTry: ['county-line', ...CITY, ...TV],
  tvAfter: ['home', 'county-line', 'county-name', 'town-line', ...TV],
  tvPeek: ['county-line', 'town-line', ...CITY, ...TV]
};

/* The only views with the street map underneath. */
const STREET = ['normal', 'tvAfter'];

/* Every layer we added. */
const OWN = [...new Set(Object.values(VIEWS).flat())];

/* ---------- Building the map ---------- */

/* Adds all of our layers. They start hidden, and setView shows the right ones. */
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;
  const style = map.getStyle();
  const label = style.layers.find(l => l.type === 'symbol')?.id;
  const tiles = Object.keys(style.sources).find(k => style.sources[k].type === 'vector');
  base = style.layers
    .filter(l => l.type !== 'background' && l.id !== 'water' && l.layout?.visibility !== 'none')
    .map(l => l.id);
  map.addSource('county', { type: 'geojson', data: counties });
  for (const s of ['town', 'line', 'tv', 'tvpoint', 'marks', 'here', 'triedpoint']) {
    map.addSource(s, { type: 'geojson', data: empty });
  }
  map.addSource('names', {
    type: 'geojson',
    data: points(counties.features.map(f => [f.properties.name, ...f.properties.c]))
  });
  map.addSource('cities', { type: 'geojson', data: points(CITIES) });
  map.addSource('rivers', { type: 'geojson', data: points(RIVERS) });
  map.addSource('offices', {
    type: 'geojson',
    data: points([
      ['Huntsville office', -86.75, 34.62],
      ['Birmingham office', -86.75, 33.1],
      ['Mobile office', -87.55, 31.45],
      ['Tallahassee office', -85.6, 31.35]
    ])
  });
  const none = ['in', ['get', 'id'], ['literal', []]];
  const under = l => map.addLayer(wear(l), label);
  /* Alabama is a little lighter than the states around it. */
  map.addLayer(
    wear({ id: 'alabama', type: 'fill', source: 'county', paint: { 'fill-color': '--m-al' } }),
    'water'
  );
  under({ id: 'land', type: 'fill', source: 'county', paint: { 'fill-color': '--m-al' } });
  under({
    id: 'parts',
    type: 'fill',
    source: 'county',
    paint: {
      'fill-color': [
        'match',
        ['get', 'o'],
        ...Object.entries(OFFICES).flatMap(([k, v]) => [k, v[1]]),
        '#ccc'
      ],
      'fill-opacity': 0.75
    }
  });
  under({
    id: 'near',
    type: 'fill',
    source: 'county',
    filter: none,
    paint: {
      'fill-color': '--m-mine',
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.1, 12, 0]
    }
  });
  under({
    id: 'home',
    type: 'fill',
    source: 'county',
    filter: none,
    paint: {
      'fill-color': '--m-mine',
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.45, 12, 0.06]
    }
  });
  under({
    id: 'tried',
    type: 'fill',
    source: 'county',
    filter: none,
    paint: { 'fill-color': '--m-tried', 'fill-opacity': 0.45 }
  });
  under({
    id: 'asked',
    type: 'fill',
    source: 'county',
    filter: none,
    paint: { 'fill-color': '#37c978', 'fill-opacity': 0.5 }
  });
  /* Many county lines follow a river, so rivers and roads go on top of them. */
  under({
    id: 'county-line',
    type: 'line',
    source: 'county',
    paint: {
      'line-color': '--m-line',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 12, 2]
    }
  });
  under({
    id: 'river',
    type: 'line',
    source: tiles,
    'source-layer': 'waterway',
    filter: ['==', ['get', 'class'], 'river'],
    paint: {
      'line-color': '--m-river',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.4, 11, 5]
    }
  });
  under({
    id: 'road',
    type: 'line',
    source: tiles,
    'source-layer': 'transportation',
    filter: ['==', ['get', 'class'], 'motorway'],
    paint: {
      'line-color': '--m-road-big',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.2, 11, 5]
    }
  });
  under({
    id: 'town-line',
    type: 'line',
    source: 'town',
    paint: { 'line-color': '--act', 'line-width': 2.5 }
  });
  under({
    id: 'tv-fill',
    type: 'fill',
    source: 'tv',
    paint: { 'fill-color': '--m-practice', 'fill-opacity': 0.3 }
  });
  under({
    id: 'tv-line',
    type: 'line',
    source: 'tv',
    paint: { 'line-color': '--m-practice', 'line-width': 3.5 }
  });
  const text = (id, source, size, color, extra = {}) =>
    map.addLayer(
      wear({
        id,
        type: 'symbol',
        source,
        ...extra.layer,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': size,
          ...extra.layout
        },
        paint: { 'text-color': color, 'text-halo-color': '--m-halo', 'text-halo-width': 1.8 }
      })
    );
  map.addLayer(
    wear({
      id: 'city',
      type: 'circle',
      source: 'cities',
      paint: {
        'circle-radius': 4.5,
        'circle-color': '--m-ink',
        'circle-stroke-color': '--m-halo',
        'circle-stroke-width': 1.5
      }
    })
  );
  text('county-name', 'names', ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16], '--m-ink', {
    layer: { minzoom: 6.4, maxzoom: 11 }
  });
  text('here', 'here', 15, '--m-ink');
  text('tried-name', 'triedpoint', 14, '--m-tried-ink', { layout: { 'text-allow-overlap': true } });
  text('city-label', 'cities', 14, '--m-ink', {
    layout: {
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': 0.6,
      'text-justify': 'auto'
    }
  });
  text('river-label', 'rivers', 14, '--m-river-ink');
  text('parts-label', 'offices', 16, '--m-ink', { layout: { 'text-allow-overlap': true } });
  text('tv-label', 'tvpoint', 15, '--m-practice-ink', { layout: { 'text-allow-overlap': true } });
  map.addLayer(
    wear({
      id: 'road-label',
      type: 'symbol',
      source: tiles,
      'source-layer': 'transportation_name',
      filter: [
        'all',
        ['==', ['get', 'class'], 'motorway'],
        ['has', 'ref'],
        ['<=', ['length', ['get', 'ref']], 3]
      ],
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 260,
        'text-field': ['concat', 'I-', ['get', 'ref']],
        'text-font': ['Noto Sans Bold'],
        'text-size': 13,
        'text-rotation-alignment': 'viewport'
      },
      paint: { 'text-color': '--m-road-ink', 'text-halo-color': '--m-halo', 'text-halo-width': 2.2 }
    })
  );
  map.addLayer(
    wear({
      id: 'mark',
      type: 'circle',
      source: 'marks',
      paint: {
        'circle-radius': 12,
        'circle-color': '--act',
        'circle-stroke-color': '--on-act',
        'circle-stroke-width': 2
      }
    })
  );
  text('mark-num', 'marks', 14, '--on-act', {
    layout: {
      'text-field': ['to-string', ['get', 'num']],
      'text-allow-overlap': true,
      'text-ignore-placement': true
    }
  });
  map.setPaintProperty('mark-num', 'text-halo-width', 0);
  text('mark-label', 'marks', 14, '--m-ink', {
    layout: {
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': 1.2,
      'text-justify': 'auto',
      'text-max-width': 9
    }
  });
  map.addLayer(
    wear({
      id: 'line',
      type: 'line',
      source: 'line',
      paint: { 'line-color': '--m-miss', 'line-width': 3, 'line-dasharray': [1.5, 1] }
    })
  );
  if (place) {
    fill();
    game ? play(game.k) : open(step);
  } else {
    setView('normal');
  }
  startWanted();
}

/* Switches to one of the views above. */
function setView(v) {
  if (!map?.getSource('county')) return;
  const street = STREET.includes(v);
  /* Only touch layers that change: resetting the rest restarts map tiles that are still loading. */
  const show = (id, on) => {
    if (((map.getLayoutProperty(id, 'visibility') || 'visible') === 'visible') !== on) {
      map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    }
  };
  base.forEach(id => show(id, street));
  show('land', !street);
  OWN.forEach(id => show(id, VIEWS[v].includes(id)));
}

/* A rule for the map: only draw the counties with these codes. */
const only = ids => ['in', ['get', 'id'], ['literal', ids]];

/* ---------- Putting things on it ---------- */

/* Puts one shape in a layer, or empties it. */
const setData = (s, g) =>
  map.getSource(s).setData(g ? { type: 'Feature', properties: {}, geometry: g } : empty);

/* Numbered landmark pins. As clues, skip roads and state lines, and anything in or right beside town, since that gives the spot away. */
const isClue = m =>
  (m.k === 'place' || m.k === 'water') &&
  miles(m.c, place.c) > 4 &&
  !/town$/.test(m.w) &&
  !m.n.includes(place.name);

/* Puts the numbered landmarks on the map. */
function drawMarks(clue) {
  const all = place.tips?.marks || [];
  const fs = all.map((m, i) => ({
    type: 'Feature',
    properties: { name: m.n, num: i + 1 },
    geometry: { type: 'Point', coordinates: m.c }
  }));
  map.getSource('marks').setData({
    type: 'FeatureCollection',
    features: clue ? fs.filter((f, i) => isClue(all[i])) : fs
  });
}

/* Tapping a landmark shows it and your town together. */
function showMark(m) {
  if (!map?.getSource('county')) return;
  setView('normal');
  setPin(place.c);
  frame([place.c, m.c], 12);
  if (phone.matches) {
    $('mapwrap').scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  }
}

/* Puts the chosen town on the map. */
function fill() {
  if (!map?.getSource('county')) return;
  const c = props(first());
  map.setFilter('home', only(place.co));
  map.setFilter(
    'near',
    only(place.co.flatMap(id => props(id).nb.map(x => x[0])).filter(id => !place.co.includes(id)))
  );
  map.getSource('here').setData(points([[`${c.name} County`, ...c.c]]));
  setData('town', place.shape && { type: 'MultiPolygon', coordinates: place.shape });
}

/* GEOGRAPHY: THE LESSONS
   What each step teaches once the question is answered or given up on.
   Uses: shared/settings.js (BOUNDS, PATHS, CITIES), shared/helpers.js ($, el, milesText, list), shared/geometry.js
     (inPolys, miles, heading), shared/live-data.js (strip), shared/places.js (place, countyName, countyWord),
     shared/map.js (map, still, frame, setPin), facts.js (FACTS, STEPS), state.js (step, reached, game, resume,
     noMap, finished and more), town-map.js (setView, drawMarks), questions.js (start, clearTries). */

'use strict';

/* ---------- Saying where things are ---------- */

/* Where a county sits in the state, in plain words, without its name. */
function countySpot(id) {
  const p = props(id);
  const [x, y] = p.c;
  const side = x < -87.35 ? 'west' : x > -86.05 ? 'east' : '';
  const where =
    y >= 33.9 || y < 32
      ? `in the ${y > 33 ? 'north' : 'south'}${side} part of Alabama`
      : side
      ? `on the ${side} side of Alabama`
      : y > 33.2
      ? 'a little above the middle of Alabama'
      : y < 32.6
      ? 'a little below the middle of Alabama'
      : 'near the middle of Alabama';
  const cities = CITIES.filter(c => c[0] !== place.name).map(c => ({ n: c[0], p: [c[1], c[2]] }));
  const here = cities.find(c => inPolys(c.p, polys(id)));
  const close = cities.map(c => ({ ...c, d: miles(c.p, p.c) })).sort((a, b) => a.d - b.d)[0];
  return `${where}${
    here
      ? `, and ${here.n} is in it too`
      : close.d < 90
      ? `, about ${milesText(close.d)} ${heading(close.p, p.c)} of ${close.n}`
      : ''
  }.`;
}

/* Which part of its county the town is in. */
function townSpot() {
  const id = first();
  const pts = countyPoints([id]);
  const xs = pts.map(q => q[0]);
  const ys = pts.map(q => q[1]);
  const part = (v, a) => {
    const lo = Math.min(...a);
    const hi = Math.max(...a);
    return (2 * v - lo - hi) / (hi - lo);
  };
  const u = part(place.c[0], xs);
  const v = part(place.c[1], ys);
  const dir =
    (v > 0.3 ? 'north' : v < -0.3 ? 'south' : '') + (u > 0.3 ? 'east' : u < -0.3 ? 'west' : '');
  return dir
    ? `in the ${dir} part of ${countyName(id)} County`
    : `near the middle of ${countyName(id)} County`;
}

/* Why to watch the counties to the west and southwest. */
const watch = () => {
  const w = props(first()).w;
  return `The Storm Prediction Center says: "${PATHS.said}" To your west or southwest: ${
    w.length ? countyWord(w) : 'Mississippi'
  }.`;
};

/* The four lessons. Each one is a function, because its words depend on the town. */
const LEARN = [
  () => ({
    title: `${place.name} is in ${countyWord(homes())}`,
    lead: `Listen for that name. TV and radio read out warnings by county. ${countyName(
      first()
    )} County is ${countySpot(first())}`,
    view: 'county',
    at: BOUNDS
  }),
  () => ({
    title: `${place.name} is ${townSpot()}`,
    lead: 'Tap a landmark to see it with your town.',
    line: place.tips?.line,
    view: 'normal',
    at: [...countyPoints(place.co), ...(place.tips?.marks || []).map(m => m.c)],
    pin: true
  }),
  () => ({
    title: `The counties around ${countyName(first())} County`,
    lead: watch(),
    view: 'around',
    at: countyPoints([first(), ...around()]),
    pin: true
  }),
  () => ({
    title: `How to find ${place.name} on a TV map`,
    lead: 'TV maps show the whole state with only a few big cities.',
    view: 'tv',
    at: BOUNDS,
    pin: true
  }),
  () => ({
    title:
      finished.size === STEPS.length
        ? `You can find ${place.name} on a map`
        : `${STEPS.length - finished.size} step${
            STEPS.length - finished.size === 1 ? '' : 's'
          } left`,
    lead:
      finished.size === STEPS.length
        ? "Here's what to remember when the weather gets bad."
        : `Still to get right: ${list(
            STEPS.filter(x => !finished.has(x.id)).map(x => x.tab)
          )}. Tap a step above to try it.`,
    view: 'normal',
    at: countyPoints([first(), ...around()]),
    pin: true
  })
];

/* ---------- Opening a step ---------- */

/* Goes to a step: the question if it's still open, or the lesson if it's done or practice is off. */
function go(i) {
  if (i >= STEPS.length || finished.has(STEPS[i].id) || noMap || strip()) {
    open(i);
  } else {
    start(i);
  }
  if (phone.matches) {
    scrollTo({ top: 0 });
  }
}

/* Shows the lesson for a step, answer included. */
function open(i, said = '') {
  step = i;
  game = null;
  reached = Math.max(reached, Math.min(3, i + 1));
  save();
  document.body.classList.remove('trying');
  $('intro').hidden = $('game').hidden = $('banner').hidden = true;
  $('study').hidden = $('steps').hidden = false;
  const s = STEPS[i];
  const L = LEARN[i]();
  drawSteps();
  $('said').textContent = said;
  $('note').textContent = '';
  $('title').textContent = L.title;
  $('lead').textContent = L.lead;
  $('line').textContent = L.line || '';
  document.querySelectorAll('[data-part]').forEach(d => {
    d.hidden = d.dataset.part !== (s?.id || 'end');
  });
  if (!s) {
    $('sum').replaceChildren(
      ...[
        ['County', list(homes())],
        ['Town', place.tips?.line || place.name],
        ['Watch', props(first()).w.length ? list(props(first()).w) : 'Mississippi'],
        ['TV map', (place.tips?.tv || []).join(' ')]
      ].flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])
    );
  }
  drawChoices();
  document.querySelector('.s-land').open = false;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', false));
  $('fact').textContent = '';
  if (!map?.getSource('county')) return;
  map.resize();
  clearTries();
  map.getSource('cities').setData(points(CITIES));
  drawMarks(false);
  setView(L.view);
  setPin(L.pin ? place.c : null);
  frame(L.at, 10);
}

/* Later steps stay locked until the county is found or shown, because they give it away. */
function drawSteps() {
  $('steps').replaceChildren(
    ...STEPS.map((x, i) => {
      const done = finished.has(x.id);
      const b = el(
        'button',
        { type: 'button', className: done ? 'done' : '', disabled: i > reached },
        el('i', { textContent: done ? '\u2713' : i + 1 }),
        el('span', { textContent: x.tab }),
        el('span', { className: 'sr', textContent: done ? ' (done)' : '' })
      );
      if (i === step) {
        b.setAttribute('aria-current', 'step');
      }
      b.onclick = () => go(i);
      return el('li', {}, b);
    })
  );
}

/* The two buttons under a lesson. No practice while the town has an urgent warning. */
let choices = [];

/* Writes the words on them. */
function drawChoices() {
  const hit = strip();
  const s = STEPS[step];
  const done = s && finished.has(s.id);
  const next = s && [
    `${done || hit ? 'Next' : 'Skip to'}${done || hit ? ':' : ''} ${s.next}`,
    () => go(step + 1)
  ];
  choices = !s
    ? []
    : hit || noMap
    ? [next]
    : done
    ? [next, ['Try it again', () => start(step)]]
    : [
        [s.hide, () => (resume?.step === step ? start(step, resume.k, resume.right) : start(step))],
        step === 3 ? ['Skip to a practice warning', () => start(3, 1)] : next
      ];
  ['try', 'skip'].forEach((id, i) => {
    $(id).hidden = !choices[i];
    $(id).textContent = choices[i]?.[0] || '';
  });
  $('paused').hidden = !hit || !s;
}

document.querySelectorAll('[data-view]').forEach(b => {
  b.onclick = () => {
    const v = b.dataset.view;
    document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b));
    $('fact').textContent = FACTS[v];
    if (!map?.getSource('county')) return;
    setView(v);
    setPin(place.c);
    frame(v === 'normal' ? countyPoints(place.co) : BOUNDS, 10);
    if (phone.matches) {
      $('mapwrap').scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
    }
  };
});

/* GEOGRAPHY: THE QUESTIONS
   Rule: a question never gives the county away. A wrong tap gets a hint, and only a right answer or giving up shows it.
   Uses: shared/settings.js (BOUNDS, CITIES), shared/helpers.js ($, milesText), shared/geometry.js (inPolys, cover,
     miles, heading), shared/live-data.js (strip), shared/places.js (counties, place, countyName, countyAt),
     shared/map.js (map, frame, setPin), practice/shapes.js (makeWarning), facts.js (STEPS), state.js (step,
     reached, game, resume, finished, props and more), town-map.js (setView, only, setData, isClue, drawMarks),
     lessons.js (countySpot, open, drawSteps). */

'use strict';

/* ---------- The questions ---------- */

/* Up to three neighbors: the ones to the west and southwest first, then other directions. */
function pickNeighbors() {
  const p = props(first());
  const west = p.nb.filter(x => p.w.includes(countyName(x[0]))).slice(0, 2);
  const out = [...west];
  const rest = p.nb.filter(x => !west.includes(x));
  for (const fresh of [true, false]) {
    for (const x of rest) {
      if (out.length < 3 && !out.includes(x) && (!fresh || !out.some(y => y[1] === x[1]))) {
        out.push(x);
      }
    }
  }
  return out;
}

/* Which questions each step asks. */
const TASKS = [
  () => [{ kind: 'county' }],
  () => [{ kind: 'town' }],
  () => pickNeighbors().map(x => ({ kind: 'around', id: x[0], dir: x[1] })),
  () => [{ kind: 'state' }, { kind: 'tv' }]
];

/* The words of each question. */
const ASK = {
  county: () => [
    `Which county is ${place.name} in?`,
    'Tap the map to guess. Every tap gives you a hint.'
  ],
  town: () => [
    `Where is ${place.name}?`,
    `It's in the shaded county. Tap the spot.${
      (place.tips?.marks || []).some(m => isClue(m) && miles(m.c, place.c) <= 25)
        ? ' The numbers are landmarks nearby.'
        : ' Every tap gives you a hint.'
    }`
  ],
  around: () => [
    `Tap ${countyName(game.id)} County`,
    `It touches ${countyName(first())} County. Every tap gives you a hint.`
  ],
  state: () => [
    `Where is ${place.name} now?`,
    'No shading this time, just like on TV. Tap the spot.'
  ],
  tv: () => [`Is ${place.name} inside the purple shape?`, '']
};

/* ---------- Asking ---------- */

/* Starts a step's questions. */
function start(i, k = 0, right = new Set()) {
  if (!place || strip()) return;
  step = i;
  resume = null;
  game = { tasks: TASKS[i](), right };
  drawSteps();
  play(k);
}

/* Asks question number k. */
function play(k) {
  const g = Object.assign(game, {
    k,
    open: true,
    misses: 0,
    tried: [],
    id: null,
    ...game.tasks[k]
  });
  document.body.classList.add('trying');
  $('note').textContent = '';
  $('intro').hidden = $('study').hidden = true;
  $('game').hidden = $('steps').hidden = false;
  $('banner').hidden = g.kind !== 'tv';
  $('count').textContent = g.tasks.length > 1 ? `Question ${k + 1} of ${g.tasks.length}` : '';
  const [ask, tip] = ASK[g.kind]();
  $('ask').textContent = ask;
  $('reply').textContent = tip;
  $('reply').className = '';
  $('yesno').hidden = g.kind !== 'tv';
  $('quit').hidden = false;
  $('quit').textContent = g.kind === 'tv' ? 'Not sure, show me' : 'I give up, show me';
  $('again').hidden = $('next').hidden = true;
  if (phone.matches) {
    scrollTo({ top: 0 });
  }
  /* The question shows right away. The map part runs again from addLayers once the map is ready. */
  if (!map?.getSource('county')) {
    $('note').textContent = 'Loading the map…';
    return;
  }
  map.resize();
  clearTries();
  setPin(null);
  drawMarks(true);
  map.getSource('cities').setData(points(CITIES.filter(c => c[0] !== place.name)));
  const c = place.c;
  if (g.kind === 'county') {
    setView('countyTry');
    frame(BOUNDS, 9);
  }
  if (g.kind === 'town') {
    setView('townTry');
    frame(
      [
        ...countyPoints([first()]),
        ...(place.tips?.marks || []).filter(m => isClue(m) && miles(m.c, c) <= 25).map(m => m.c)
      ],
      10
    );
  }
  if (g.kind === 'around') {
    map.setFilter('asked', only([g.id]));
    setView('aroundTry');
    frame(countyPoints([first(), ...around()]), 9);
  }
  if (g.kind === 'state') {
    setView('stateTry');
    frame(BOUNDS, 9);
  }
  if (g.kind === 'tv') {
    drawWarning();
    setView('tvTry');
    frame(
      [
        [c[0] - 1.1, c[1] - 0.85],
        [c[0] + 1.1, c[1] + 0.85]
      ],
      9
    );
  }
}

/* One made-up tornado warning. The Practice page has more, and harder ones. */
function drawWarning() {
  let w = null;
  for (let i = 0; i < 6 && !w; i++) {
    w = makeWarning(place, { kind: 'tornado', inside: Math.random() < 0.5 });
  }
  game.inside = w.inside;
  game.sameCounty = place.co.some(id =>
    cover({ shape: counties.byId[id].geometry.coordinates }, w.geom)
  );
  setData('tv', w.geom);
  map.getSource('tvpoint').setData(points([['PRACTICE', ...w.c]]));
}

/* ---------- Wrong and right ---------- */

/* Wrong taps so far: each county tapped turns yellow and shows its name. */
function drawTries() {
  map.setFilter('tried', only(game.tried));
  map
    .getSource('triedpoint')
    .setData(points(game.tried.map(id => [countyName(id), ...props(id).c])));
}

/* Wipes the map before a new question. */
function clearTries() {
  ['line', 'tv', 'tvpoint', 'triedpoint'].forEach(x => setData(x, null));
  map.setFilter('tried', only([]));
}

/* A wrong tap never ends the question. It gives a hint, and a bigger one from the third miss on. */
function miss(text, more) {
  game.misses++;
  $('reply').className = 'wrong';
  $('reply').textContent = text + (game.misses >= 3 && more ? ` Bigger hint: ${more}` : '');
}

/* Right answers end the question. The practice warning is yes or no, so it also ends when wrong. */
function finish(ok, text) {
  const g = game;
  const last = g.k === g.tasks.length - 1;
  g.open = false;
  if (ok) {
    g.right.add(g.k);
  }
  if (g.right.size === g.tasks.length) {
    finished.add(STEPS[step].id);
    save();
  }
  if (last && g.kind !== 'tv') {
    open(step, text);
    if (phone.matches) {
      scrollTo({ top: 0 });
    }
    return;
  }
  drawSteps();
  $('reply').className = ok ? 'right' : 'wrong';
  $('reply').textContent = text;
  $('yesno').hidden = $('quit').hidden = true;
  $('next').hidden = false;
  $('again').hidden = g.kind !== 'tv';
  $('next').textContent = !last ? 'Next question' : reached ? 'Finish' : 'Next: your county';
  $('next').classList.toggle('main', ok);
  $('again').classList.toggle('main', !ok);
  map.getSource('cities').setData(points(CITIES));
  if (g.kind === 'around') {
    clearTries();
    setView('aroundAfter');
  }
  if (g.kind === 'state') {
    setView('stateAfter');
  }
  if (g.kind === 'tv') {
    setView(reached ? 'tvAfter' : 'tvPeek');
  }
  setPin(place.c);
}

/* Someone tapped the map. Works out whether they're right, and what to say if not. */
function tap(c) {
  if (!counties) return;
  const f = countyAt(c);
  if (!game) {
    if (place && f) {
      $('note').textContent = `That's ${f.properties.name} County.`;
    }
    return;
  }
  if (!game.open || game.kind === 'tv') return;
  if (!f) {
    $('reply').className = '';
    $('reply').textContent = "That's outside Alabama. Tap again.";
    return;
  }
  const id = f.properties.id;
  const name = f.properties.name;
  const home = props(first());
  const d = miles(c, place.c);
  const countTap = () => {
    if (!game.tried.includes(id)) {
      game.tried.push(id);
    }
    drawTries();
  };
  if (game.kind === 'county') {
    if (place.co.includes(id)) return finish(true, `Right, that's ${name} County.`);
    countTap();
    miss(
      `That's ${name} County. ${
        home.nb.some(x => x[0] === id) ? "So close. It's the next county" : 'Look'
      } ${heading(props(id).c, home.c)}${home.nb.some(x => x[0] === id) ? '' : ' of there'}.`,
      `it's ${countySpot(first())}`
    );
  } else if (game.kind === 'around') {
    const to = props(game.id);
    if (id === game.id)
      return finish(
        true,
        `Right, that's ${name} County.${
          home.w.includes(name) ? " It's to your west or southwest." : ''
        }`
      );
    if (id !== first()) {
      countTap();
    }
    miss(
      id === first()
        ? `That's your own county. ${to.name} County is ${game.dir} of it.`
        : `That's ${name} County. ${to.name} County is ${game.dir} of yours.`
    );
  } else {
    const close = game.kind === 'town';
    const ok = close
      ? d <= 6 || (!!place.shape && inPolys(c, place.shape))
      : d <= 12 || place.co.includes(id);
    if (ok) {
      setData('line', { type: 'LineString', coordinates: [c, place.c] });
      return finish(
        true,
        `You got it. Your tap was ${d < 1 ? 'less than a mile' : milesText(d)} from the middle of ${
          place.name
        }.`
      );
    }
    setPin(c, '#e0a020');
    if (close && !place.co.includes(id))
      return miss(`That's ${name} County. Tap inside the shaded county.`, place.tips?.line);
    miss(
      `${close ? 'Not quite.' : `That's ${name} County.`} ${place.name} is about ${milesText(
        d
      )} ${heading(c, place.c)} of your tap.`,
      close ? place.tips?.line : (place.tips?.tv || []).slice(0, 2).join(' ')
    );
  }
}

document.querySelectorAll('[data-a]').forEach(b => {
  b.onclick = () => {
    if (!game?.open) return;
    const yes = b.dataset.a === 'yes';
    const ok = yes === game.inside;
    finish(ok, `${ok ? 'Right.' : 'Not this time.'} ${why()}`);
  };
});

/* Explains the practice warning. */
const why = () =>
  `${
    game.inside
      ? `${place.name} is inside it. In a real tornado warning, you'd go to your safe place.`
      : game.sameCounty
      ? `The shape covers part of your county, but not ${place.name}. You'd still watch closely.`
      : `${place.name} is outside it, and so is the rest of your county.`
  }`;

/* GEOGRAPHY: START
   Runs when the page opens, and connects the buttons. Begin here and follow each name to its own file.
   Uses: shared/settings.js (REFRESH), shared/helpers.js ($, el, store, list), shared/geometry.js (COMPASS),
     shared/live-data.js (refreshAlerts, strip), shared/places.js (place, loadPlaces, asPlace, outline, countyName,
     remember, startTown), shared/search.js (shortName, nameIn, setupSearch), shared/map.js (startMap), facts.js
     (OFFICES, STEPS), state.js (step, reached, game, resume, noMap, wanted and more), town-map.js (addLayers,
     showMark, fill), lessons.js (go, open, choices, drawChoices), questions.js (play, finish, tap, why). */

'use strict';

/* Someone picked a town. Loads its landmarks and opens the step they were on. */
async function chooseTown(t, keep) {
  const mine = ++pickNo;
  const p = asPlace(t);
  $('note').textContent = '';
  if (!(await outline(p))) {
    $(
      'note'
    ).textContent = `The landmarks for ${p.name} didn't load. Check your connection and pick it again.`;
  }
  if (mine !== pickNo) return;
  if (p.tips) {
    p.tips = {
      ...p.tips,
      line: p.tips.line.replaceAll(p.name, shortName(p.name)),
      tv: p.tips.tv.map(x => x.replaceAll(p.name, shortName(p.name)))
    };
  }
  p.name = p.mid = shortName(p.name);
  place = p;
  remember(p.s);
  /* Progress is kept on this device for one town at a time. */
  let saved = null;
  try {
    saved = JSON.parse(store.get('path'));
  } catch {}
  const same = saved?.s === p.s;
  finished = new Set(same && Array.isArray(saved.done) ? saved.done : []);
  reached = same && saved.reached > 0 ? Math.min(3, saved.reached) : 0;
  resume = null;
  nameIn(p.name);
  history.replaceState(null, '', `?town=${p.s}${keep ? location.hash : ''}`);
  $('tv').replaceChildren(...(p.tips?.tv || []).map(t => el('li', { textContent: t })));
  $('marks').replaceChildren(
    ...(p.tips?.marks || []).map((m, i) => {
      const b = el(
        'button',
        { type: 'button' },
        el('i', { textContent: i + 1 }),
        el(
          'span',
          {},
          el('b', { textContent: m.n }),
          ' ',
          el('em', { textContent: m.w }),
          el('span', { textContent: m.f })
        )
      );
      b.onclick = () => showMark(m);
      return el('li', {}, b);
    })
  );
  const offices = [...new Set(p.co.map(id => OFFICES[props(id).o][0]))];
  $('office').textContent = `Your warnings come from the National Weather Service ${
    offices.length > 1 ? 'offices' : 'office'
  } in ${list(offices)}.`;
  $('around').replaceChildren(
    ...COMPASS.flatMap(d => {
      const n = props(first())
        .nb.filter(x => x[1] === d)
        .map(x => countyName(x[0]));
      return n.length
        ? [
            el('dt', { textContent: d[0].toUpperCase() + d.slice(1) }),
            el('dd', { textContent: list(n) })
          ]
        : [];
    })
  );
  fill();
  go(firstLeft());
  onAlerts();
}

/* ---------- Buttons ---------- */

$('try').onclick = () => choices[0]?.[1]();

$('skip').onclick = () => choices[1]?.[1]();

$('again').onclick = () => play(game.k);

$('next').onclick = () => {
  if (game.k < game.tasks.length - 1) return play(game.k + 1);
  if (reached) {
    go(STEPS.length);
  } else {
    go(0);
  }
};

/* Giving up shows the lesson. Trying again picks up at the same question. */
$('quit').onclick = () => {
  if (game.kind === 'tv') return finish(false, why());
  resume = { step, k: game.k, right: game.right };
  open(step);
  if (phone.matches) {
    scrollTo({ top: 0 });
  }
};

$('over').onclick = () => {
  finished = new Set();
  reached = 0;
  save();
  go(0);
};

/* ---------- Start ---------- */

/* New warnings arrived. An urgent one for this town ends the practice. */
function onAlerts() {
  if (!place) return;
  if (strip() && game) {
    open(step);
  } else if (!game) {
    drawChoices();
  }
}

(async () => {
  setupSearch();
  try {
    startMap(tap, addLayers);
  } catch (e) {
    noMap = true;
    console.warn('Map failed', e);
    $('map').textContent = "The map can't load on this device.";
  }
  if (!(await loadPlaces())) {
    $('note').textContent = "The town list didn't load. Check your connection and reload the page.";
    return;
  }
  const { asked, town } = startTown();
  const hash = location.hash.slice(1);
  wanted = hash === 'tv';
  if (town) {
    await chooseTown(town, true);
  } else if (asked) {
    $('note').textContent = "That link doesn't match an Alabama town. Type your town instead.";
  }
  await refreshAlerts();
  addLayers();
  startWanted();
  setInterval(refreshAlerts, REFRESH);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshAlerts();
    }
  });
})();
