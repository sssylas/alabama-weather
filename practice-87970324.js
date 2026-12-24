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

/* PRACTICE PAGE
   Every round draws a new made-up warning and asks: is your town in it?
   It gets harder as you get them right.

   The order things happen in:
     chooseTown()  someone picks a town
     next()        starts a round and asks the question
     answer()      someone taps Yes, No or Not sure
     why()         writes the sentence that explains the answer
     show(), draw() put the round on the map
   Uses: shared/settings.js (BOUNDS, CITIES), shared/helpers.js ($, el, store, milesText), shared/geometry.js
     (polysOf, cover, edgeFrom), shared/live-data.js (keepAlertsFresh, strip), shared/places.js (counties, place,
     loadPlaces, asPlace, outline, countyName and more), shared/search.js (nameIn, setupSearch), shared/map.js (map,
     ready, empty, still, wear, startMap and more), shapes.js (KINDS, between, makeRound). */
'use strict';

/* ---------- what the page remembers ---------- */
let round = null; /* the round being played, or null when there isn't one */
let level = 0; /* 0 = zoomed in, 1 = whole state, 2 = three warnings at once */
let good = 0; /* right answers at this level. Two moves you up. */
let run = 0; /* right answers in a row */
let best =
  +store.get('best') ||
  0; /* longest run ever, saved on this device. The + turns text into a number. */

const TIP = [
  'This is zoomed in on your part of the state.',
  'This is the whole state, like on TV.',
  'Three at once, like on a busy storm day.'
];

/* a('tornado') gives "a tornado warning" */
const a = kind => `a ${KINDS[kind].name}`;

/* ---------- a round ---------- */

/* Ends the round and goes back to the start of the page. */
function stop() {
  round = null;
  document.body.classList.remove('trying');

  $('paused').hidden = !strip(); /* strip() is true when the town has a real warning */
  $('intro').hidden = false;
  $('game').hidden = $('banner').hidden = true;

  if (map?.getSource('county')) {
    draw();
    setPin(null);
    map.resize();
    frame(BOUNDS, 9);
  }
}

/* Starts a new round and asks the question. */
function next() {
  /* No town yet, or a real warning is out: don't practice. */
  if (!place || strip()) return stop();

  round = makeRound(place, level);
  if (!round) {
    stop();
    $('note').textContent = "That one didn't work. Pick your town again to keep going.";
    return;
  }
  round.open = true; /* open = still waiting for an answer */

  const [s] = round.shapes; /* the first shape */
  const many = round.shapes.length > 1;

  /* Show the question, hide the last answer. */
  document.body.classList.add('trying');
  $('intro').hidden = $('after').hidden = $('reply').hidden = true;
  $('count').textContent = '';
  $('game').hidden = $('choices').hidden = $('banner').hidden = false;

  $('ask').textContent = many
    ? `Which warning is ${place.name} in?`
    : `Is ${place.name} in this ${KINDS[s.kind].name}?`;

  $('tip').textContent = many
    ? TIP[2]
    : s.kind === 'watch'
    ? 'A watch covers whole counties.'
    : TIP[round.close ? 0 : 1];

  /* Each button is a pair: the words on it, and the answer it gives. "Not sure" gives an empty answer. */
  const buttons = many
    ? [...round.shapes.map(x => [x.letter, x.letter]), ['None', 'none'], ['Not sure', '']]
    : [
        ['Yes', 'yes'],
        ['No', 'no'],
        ['Not sure', '']
      ];

  $('choices').replaceChildren(
    ...buttons.map(([text, say]) => {
      const b = el('button', { type: 'button', textContent: text });
      b.onclick = () => answer(say);
      return b;
    })
  );

  /* The close-up is moved a little at random, since a town right in the middle would give it away. */
  const [x, y] = place.c; /* c = center: [longitude, latitude] */
  const dx = between(-0.45, 0.45);
  const dy = between(-0.35, 0.35);
  round.view = round.close
    ? [[x + dx - 1.05, y + dy - 0.8], [x + dx + 1.05, y + dy + 0.8], ...s.geom.coordinates[0]]
    : BOUNDS;

  show();
}

/* Someone picked an answer. */
function answer(say) {
  if (!round?.open) return; /* already answered */
  const ok = say === round.right;
  round.open = false;

  if (ok) {
    run++;
    if (++good >= 2 && level < 2) {
      /* two right: harder */
      level++;
      good = 0;
    }
    if (run > best) {
      best = run;
      store.set('best', best);
    }
  } else {
    run = good = 0;
    level = Math.max(0, level - 1); /* easier, but never below 0 */
  }

  $('reply').className = ok ? 'right' : 'wrong';
  $('reply').textContent = `${ok ? 'Right. ' : say ? 'Not this time. ' : ''}${why()}`;

  const streak =
    run >= 5 ? `${run} in a row. You can read a warning map.` : run > 1 ? `${run} in a row.` : '';
  const record = best > run && best > 1 ? ` Your best is ${best} in a row.` : '';
  $('count').textContent = `${streak}${record}`.trim();

  $('choices').hidden = true;
  $('after').hidden = $('reply').hidden = false;
  show();

  /* On a phone the answer can be below the map, so scroll to it. */
  if (matchMedia('(max-width: 999px)').matches) {
    $('reply').scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  }
}

/* Says where the town was, and what you'd do if it were real. */
function why() {
  const hit = round.shapes.find(s => s.inside); /* the warning the town is in, if any */
  const t = place.name;
  const act = hit && ` In a real one, ${KINDS[hit.kind].act}.`;
  const [s] = round.shapes;
  const homes =
    place.co.map(countyName); /* the names of the town's counties. A few towns are in two. */
  const two = homes.length > 1;

  /* A watch goes by whole counties, so the answer talks about the county. */
  if (s.kind === 'watch') {
    const it = `${t} is in ${countyWord(homes)}, and `;
    if (hit) return `${it}${two ? "they're" : 'that county is'} in the watch.${act}`;

    /* nb = neighbors. Find one that is in the watch, and which way it is. */
    const [id, way] = place.co
      .flatMap(id => counties.byId[id].properties.nb)
      .find(x => s.ids.includes(x[0]));
    return `${it}${two ? "they aren't" : "that county isn't"} in the watch. ${countyName(
      id
    )} County, just ${way}, is.`;
  }

  /* The town is in a warning. */
  if (hit) {
    return `${hit.part ? `The middle of ${t}` : t} is in ${
      hit.letter ? `${hit.letter}, ${a(hit.kind)}` : 'it'
    }.${act}`;
  }

  /* The town is outside all of them: find the closest edge. */
  const near = round.shapes
    .map(x => ({ ...x, e: edgeFrom(place.c, x.geom) })) /* e = distance and direction to its edge */
    .sort((x, y) => x.e.d - y.e.d)[0];

  /* Does it cover part of the town's county? That's the mistake people make most. */
  const shared = place.co.find(id =>
    cover({ shape: polysOf(counties.byId[id].geometry) }, near.geom)
  );

  const which = near.letter
    ? `all three. The closest is ${near.letter}, `
    : 'it. The closest edge is ';
  const lesson = shared
    ? ` It covers part of ${countyName(
        shared
      )} County, but not ${t}. That's why the shape matters more than the county name.`
    : '';
  return `${t} is outside ${which}about ${milesText(near.e.d)} ${near.e.way}.${lesson}`;
}

/* ---------- map ---------- */

/* Turns [name, longitude, latitude] rows into points the map can draw. */
const dots = l => ({
  type: 'FeatureCollection',
  features: l.map(([name, x, y]) => ({
    type: 'Feature',
    properties: { name },
    geometry: { type: 'Point', coordinates: [x, y] }
  }))
});

/* Sets up the map once. A source is the data, and a layer is how it's drawn. Later layers go on top.
   Colors are names from colors.css ('--m-line'), and wear() fills them in for light or dark. */
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;

  /* Like a TV map: no streets, only counties and a few cities. */
  for (const l of map.getStyle().layers) {
    if (l.type !== 'background' && l.id !== 'water') {
      map.setLayoutProperty(l.id, 'visibility', 'none');
    }
  }

  /* The data. These four start empty, and draw() fills them in every round. */
  map.addSource('county', { type: 'geojson', data: counties });
  for (const s of ['town', 'warn', 'label', 'city']) {
    map.addSource(s, { type: 'geojson', data: empty });
  }
  map.addSource('names', {
    type: 'geojson',
    data: dots(counties.features.map(f => [`${f.properties.name} County`, ...f.properties.c]))
  });

  /* The shapes and lines, from the bottom up. */
  map.addLayer(
    wear({
      id: 'land',
      type: 'fill',
      source: 'county',
      paint: { 'fill-color': '--m-al' }
    })
  );
  map.addLayer(
    wear({
      id: 'home',
      type: 'fill',
      source: 'county',
      filter: ['in', ['get', 'id'], ['literal', []]],
      paint: { 'fill-color': '--m-mine', 'fill-opacity': 0.22 }
    })
  );
  map.addLayer(
    wear({
      id: 'county-line',
      type: 'line',
      source: 'county',
      paint: {
        'line-color': '--m-line',
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.8, 12, 2]
      }
    })
  );
  map.addLayer(
    wear({
      id: 'warn-fill',
      type: 'fill',
      source: 'warn',
      paint: { 'fill-color': '--m-practice', 'fill-opacity': ['get', 'fill'] }
    })
  );
  map.addLayer(
    wear({
      id: 'warn-line',
      type: 'line',
      source: 'warn',
      paint: { 'line-color': '--m-practice', 'line-width': ['get', 'wide'] }
    })
  );
  map.addLayer(
    wear({
      id: 'town-line',
      type: 'line',
      source: 'town',
      paint: { 'line-color': '--act', 'line-width': 2.5 }
    })
  );

  /* The words. All of them are alike, so this makes one from the few things that differ. */
  const text = (id, source, size, color, more = {}, zoom = {}) =>
    map.addLayer(
      wear({
        id,
        type: 'symbol',
        source,
        ...zoom,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Bold'],
          'text-size': size,
          ...more
        },
        paint: { 'text-color': color, 'text-halo-color': '--m-halo', 'text-halo-width': 1.8 }
      })
    );

  map.addLayer(
    wear({
      id: 'city-dot',
      type: 'circle',
      source: 'city',
      paint: {
        'circle-radius': 4.5,
        'circle-color': '--m-ink',
        'circle-stroke-color': '--m-halo',
        'circle-stroke-width': 1.5
      }
    })
  );
  text(
    'county-name',
    'names',
    ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16],
    '--m-ink',
    { 'text-max-width': 7 },
    { minzoom: 6.2 }
  );
  text('city', 'city', 14, '--m-ink', {
    'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
    'text-radial-offset': 0.6,
    'text-justify': 'auto'
  });
  /* A single letter (A, B, C) is big and centered. The word PRACTICE is smaller and sits above the shape. */
  text(
    'label',
    'label',
    ['case', ['==', ['length', ['get', 'name']], 1], 24, 15],
    '--m-practice-ink',
    {
      'text-allow-overlap': true,
      'text-anchor': ['case', ['==', ['length', ['get', 'name']], 1], 'center', 'bottom']
    }
  );

  round ? show() : stop();
}

/* Puts this round's shapes on the map.
   The town's own name, county and pin stay off the map until the question is answered. */
function draw() {
  const told = !!round && !round.open; /* true once it's been answered */
  const shapes = round?.shapes || [];
  const fs = features => ({ type: 'FeatureCollection', features });

  /* The warnings. A watch is drawn as whole counties, anything else as its own shape. */
  map.getSource('warn').setData(
    fs(
      shapes.flatMap(s =>
        (s.ids ? s.ids.map(id => counties.byId[id].geometry) : [s.geom]).map(geometry => ({
          type: 'Feature',
          properties: {
            fill: told && shapes.length > 1 && !s.inside ? 0.1 : 0.26 /* the wrong ones fade */,
            wide: s.ids ? 1.5 : 3
          },
          geometry
        }))
      )
    )
  );

  /* Letters go in the middle. The word goes above the shape, so it doesn't cover the counties inside. */
  const top = s =>
    polysOf(s.geom)
      .flatMap(p => p[0])
      .reduce((a, b) => (b[1] > a[1] ? b : a)); /* its northernmost corner */
  map
    .getSource('label')
    .setData(dots(shapes.map(s => [s.letter || 'PRACTICE', ...(s.letter ? s.c : top(s))])));

  /* Everything that would give the answer away waits for told. */
  map.getSource('city').setData(dots(CITIES.filter(c => told || c[0] !== place?.name)));
  map.getSource('town').setData(
    told && place.shape
      ? {
          type: 'Feature',
          properties: {},
          geometry: { type: 'MultiPolygon', coordinates: place.shape }
        }
      : empty
  );
  map.setFilter('home', ['in', ['get', 'id'], ['literal', told ? place.co : []]]);
  map.setLayoutProperty('county-name', 'visibility', told || round?.close ? 'visible' : 'none');
}

/* Draws the round and moves the map to it. */
function show() {
  if (!map?.getSource('county')) return;
  map.resize();
  draw();
  setPin(round.open ? null : place.c);

  if (round.open) return frame(round.view, 9, !round.close);

  /* Answered: show the town, its county, and the warning it was in (or the closest one). */
  const s =
    round.shapes.find(x => x.inside) ||
    round.shapes.map(x => ({ ...x, d: edgeFrom(place.c, x.geom).d })).sort((x, y) => x.d - y.d)[0];
  frame([place.c, ...countyBox(place.co), ...polysOf(s.geom).flatMap(p => p[0])], 9);
}

/* Every corner of these counties, so the map can fit them all in. */
const countyBox = ids => ids.flatMap(id => polysOf(counties.byId[id].geometry).flatMap(p => p[0]));

/* ---------- start ---------- */

/* The town box calls this when someone picks a town. t is one row of data/towns.json. */
async function chooseTown(t) {
  const p = asPlace(t);
  $('note').textContent = '';
  if (!(await outline(p))) {
    $(
      'note'
    ).textContent = `The outline for ${p.name} didn't load, so only its center is being checked.`;
  }

  place = p;
  remember(p.s);
  level = good = run = 0;
  nameIn(p.name);
  history.replaceState(
    null,
    '',
    `?town=${p.s}`
  ); /* puts the town in the address, without reloading */
  next();
}

$('next').onclick = () => {
  next();
  if (matchMedia('(max-width: 999px)').matches) {
    scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
  }
};

/* live-data.js calls this every minute, after it checks for real warnings.
   A real warning for the town stops practice, so nobody mixes up the two. */
function onAlerts() {
  const hit = strip();
  if (hit && round) {
    stop();
  } else if (!hit && !round && place) {
    next();
  }
}

/* Runs once when the page opens. */
(async () => {
  setupSearch();

  try {
    startMap(() => {}, addLayers);
  } catch (e) {
    console.warn('Map failed', e);
    $('map').textContent = "The map can't load on this device.";
  }

  if (!(await loadPlaces())) {
    $('note').textContent = "The town list didn't load. Check your connection and reload the page.";
    return;
  }
  addLayers();

  /* Start with the town in the address, or the last one this person picked. */
  const { asked, town } = startTown();
  if (town) {
    await chooseTown(town);
  } else if (asked) {
    $('note').textContent = "That link doesn't match an Alabama town. Type your town instead.";
  }

  keepAlertsFresh();
})();
