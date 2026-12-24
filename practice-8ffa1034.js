/* PRACTICE PAGE
   Every round draws a new made-up warning and asks: is your town in it?
   It gets harder as you get them right.

   The order things happen in:
     chooseTown()  someone picks a town
     next()        starts a round and asks the question
     answer()      someone taps Yes, No or Not sure
     why()         writes the sentence that explains the answer
     show(), draw() put the round on the map

   Things used here that live in other files:
     core.js    $, el, store, place, towns, strip, frame, setPin, cName, countyWord, edgeFrom, cover, mi
     shapes.js  makeRound, KINDS, rnd */
'use strict';

/* ---------- what the page remembers ---------- */
let round = null;                    /* the round being played, or null when there isn't one */
let level = 0;                       /* 0 = zoomed in, 1 = whole state, 2 = three warnings at once */
let good = 0;                        /* right answers at this level. Two moves you up. */
let run = 0;                         /* right answers in a row */
let best = +store.get('best') || 0;  /* longest run ever, saved on this device. The + turns text into a number. */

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

  $('paused').hidden = !strip();  /* strip() is true when the town has a real warning */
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
    $('note').textContent = 'That one didn\'t work. Pick your town again to keep going.';
    return;
  }
  round.open = true;  /* open = still waiting for an answer */

  const [s] = round.shapes;  /* the first shape */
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
    : [['Yes', 'yes'], ['No', 'no'], ['Not sure', '']];

  $('choices').replaceChildren(...buttons.map(([text, say]) => {
    const b = el('button', { type: 'button', textContent: text });
    b.onclick = () => answer(say);
    return b;
  }));

  /* The close-up is moved a little at random, since a town right in the middle would give it away. */
  const [x, y] = place.c;  /* c = center: [longitude, latitude] */
  const dx = rnd(-.45, .45);
  const dy = rnd(-.35, .35);
  round.view = round.close
    ? [[x + dx - 1.05, y + dy - .8], [x + dx + 1.05, y + dy + .8], ...s.geom.coordinates[0]]
    : BOUNDS;

  show();
}

/* Someone picked an answer. */
function answer(say) {
  if (!round?.open) return;  /* already answered */
  const ok = say === round.right;
  round.open = false;

  if (ok) {
    run++;
    if (++good >= 2 && level < 2) {  /* two right: harder */
      level++;
      good = 0;
    }
    if (run > best) {
      best = run;
      store.set('best', best);
    }
  } else {
    run = good = 0;
    level = Math.max(0, level - 1);  /* easier, but never below 0 */
  }

  $('reply').className = ok ? 'right' : 'wrong';
  $('reply').textContent = `${ok ? 'Right. ' : say ? 'Not this time. ' : ''}${why()}`;

  const streak = run >= 5
    ? `${run} in a row. You can read a warning map.`
    : run > 1
      ? `${run} in a row.`
      : '';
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
  const hit = round.shapes.find(s => s.inside);  /* the warning the town is in, if any */
  const t = place.name;
  const act = hit && ` In a real one, ${KINDS[hit.kind].act}.`;
  const [s] = round.shapes;
  const homes = place.co.map(cName);  /* the names of the town's counties. A few towns are in two. */
  const two = homes.length > 1;

  /* A watch goes by whole counties, so the answer talks about the county. */
  if (s.kind === 'watch') {
    const it = `${t} is in ${countyWord(homes)}, and `;
    if (hit) return `${it}${two ? 'they\'re' : 'that county is'} in the watch.${act}`;

    /* nb = neighbors. Find one that is in the watch, and which way it is. */
    const [id, way] = place.co
      .flatMap(id => counties.byId[id].properties.nb)
      .find(x => s.ids.includes(x[0]));
    return `${it}${two ? 'they aren\'t' : 'that county isn\'t'} in the watch. ${cName(id)} County, just ${way}, is.`;
  }

  /* The town is in a warning. */
  if (hit) {
    return `${hit.part ? `The middle of ${t}` : t} is in ${hit.letter ? `${hit.letter}, ${a(hit.kind)}` : 'it'}.${act}`;
  }

  /* The town is outside all of them: find the closest edge. */
  const near = round.shapes
    .map(x => ({ ...x, e: edgeFrom(place.c, x.geom) }))  /* e = distance and direction to its edge */
    .sort((x, y) => x.e.d - y.e.d)[0];

  /* Does it cover part of the town's county? That's the mistake people make most. */
  const shared = place.co.find(id => cover({ shape: polysOf(counties.byId[id].geometry) }, near.geom));

  const which = near.letter ? `all three. The closest is ${near.letter}, ` : 'it. The closest edge is ';
  const lesson = shared
    ? ` It covers part of ${cName(shared)} County, but not ${t}. That's why the shape matters more than the county name.`
    : '';
  return `${t} is outside ${which}about ${mi(near.e.d)} ${near.e.way}.${lesson}`;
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
   Colors are names from style.css ('--m-line'), and wear() fills them in for light or dark. */
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;

  /* Like a TV map: no streets, only counties and a few cities. */
  for (const l of map.getStyle().layers) {
    if (l.type !== 'background' && l.id !== 'water') map.setLayoutProperty(l.id, 'visibility', 'none');
  }

  /* The data. These four start empty, and draw() fills them in every round. */
  map.addSource('county', { type: 'geojson', data: counties });
  for (const s of ['town', 'warn', 'label', 'city']) map.addSource(s, { type: 'geojson', data: empty });
  map.addSource('names', {
    type: 'geojson',
    data: dots(counties.features.map(f => [`${f.properties.name} County`, ...f.properties.c]))
  });

  /* The shapes and lines, from the bottom up. */
  map.addLayer(wear({
    id: 'land', type: 'fill', source: 'county',
    paint: { 'fill-color': '--m-al' }
  }));
  map.addLayer(wear({
    id: 'home', type: 'fill', source: 'county',
    filter: ['in', ['get', 'id'], ['literal', []]],
    paint: { 'fill-color': '--m-mine', 'fill-opacity': .22 }
  }));
  map.addLayer(wear({
    id: 'county-line', type: 'line', source: 'county',
    paint: { 'line-color': '--m-line', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .8, 12, 2] }
  }));
  map.addLayer(wear({
    id: 'warn-fill', type: 'fill', source: 'warn',
    paint: { 'fill-color': '--m-practice', 'fill-opacity': ['get', 'fill'] }
  }));
  map.addLayer(wear({
    id: 'warn-line', type: 'line', source: 'warn',
    paint: { 'line-color': '--m-practice', 'line-width': ['get', 'wide'] }
  }));
  map.addLayer(wear({
    id: 'town-line', type: 'line', source: 'town',
    paint: { 'line-color': '--act', 'line-width': 2.5 }
  }));

  /* The words. All of them are alike, so this makes one from the few things that differ. */
  const text = (id, source, size, color, more = {}, zoom = {}) => map.addLayer(wear({
    id, type: 'symbol', source, ...zoom,
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': size, ...more },
    paint: { 'text-color': color, 'text-halo-color': '--m-halo', 'text-halo-width': 1.8 }
  }));

  map.addLayer(wear({
    id: 'city-dot', type: 'circle', source: 'city',
    paint: { 'circle-radius': 4.5, 'circle-color': '--m-ink', 'circle-stroke-color': '--m-halo', 'circle-stroke-width': 1.5 }
  }));
  text('county-name', 'names', ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16], '--m-ink',
    { 'text-max-width': 7 }, { minzoom: 6.2 });
  text('city', 'city', 14, '--m-ink',
    { 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .6, 'text-justify': 'auto' });
  /* A single letter (A, B, C) is big and centered. The word PRACTICE is smaller and sits above the shape. */
  text('label', 'label', ['case', ['==', ['length', ['get', 'name']], 1], 24, 15], '--m-practice-ink',
    { 'text-allow-overlap': true, 'text-anchor': ['case', ['==', ['length', ['get', 'name']], 1], 'center', 'bottom'] });

  round ? show() : stop();
}

/* Puts this round's shapes on the map.
   The town's own name, county and pin stay off the map until the question is answered. */
function draw() {
  const told = !!round && !round.open;  /* true once it's been answered */
  const shapes = round?.shapes || [];
  const fs = features => ({ type: 'FeatureCollection', features });

  /* The warnings. A watch is drawn as whole counties, anything else as its own shape. */
  map.getSource('warn').setData(fs(shapes.flatMap(s =>
    (s.ids ? s.ids.map(id => counties.byId[id].geometry) : [s.geom]).map(geometry => ({
      type: 'Feature',
      properties: {
        fill: told && shapes.length > 1 && !s.inside ? .1 : .26,  /* the wrong ones fade */
        wide: s.ids ? 1.5 : 3
      },
      geometry
    }))
  )));

  /* Letters go in the middle. The word goes above the shape, so it doesn't cover the counties inside. */
  const top = s => polysOf(s.geom).flatMap(p => p[0]).reduce((a, b) => b[1] > a[1] ? b : a);  /* its northernmost corner */
  map.getSource('label').setData(dots(shapes.map(s => [s.letter || 'PRACTICE', ...(s.letter ? s.c : top(s))])));

  /* Everything that would give the answer away waits for told. */
  map.getSource('city').setData(dots(CITIES.filter(c => told || c[0] !== place?.name)));
  map.getSource('town').setData(told && place.shape
    ? { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: place.shape } }
    : empty);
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
  const s = round.shapes.find(x => x.inside)
    || round.shapes
      .map(x => ({ ...x, d: edgeFrom(place.c, x.geom).d }))
      .sort((x, y) => x.d - y.d)[0];
  frame([place.c, ...countyBox(place.co), ...polysOf(s.geom).flatMap(p => p[0])], 9);
}

/* Every corner of these counties, so the map can fit them all in. */
const countyBox = ids => ids.flatMap(id => polysOf(counties.byId[id].geometry).flatMap(p => p[0]));


/* ---------- start ---------- */

/* The town box calls this when someone picks a town. t is one row of data/towns.json. */
async function chooseTown(t) {
  const p = asPlace(t);
  $('note').textContent = '';
  if (!await outline(p)) $('note').textContent = `The outline for ${p.name} didn't load, so only its center is being checked.`;

  place = p;
  remember(p.s);
  level = good = run = 0;
  nameIn(p.name);
  history.replaceState(null, '', `?town=${p.s}`);  /* puts the town in the address, without reloading */
  next();
}

$('next').onclick = () => {
  next();
  if (matchMedia('(max-width: 999px)').matches) scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
};

/* core.js calls this every minute, after it checks for real warnings.
   A real warning for the town stops practice, so nobody mixes up the two. */
function onAlerts() {
  const hit = strip();
  if (hit && round) stop();
  else if (!hit && !round && place) next();
}

/* Runs once when the page opens. */
(async () => {
  setupSearch();

  try {
    startMap(() => { }, addLayers);
  } catch (e) {
    console.warn('Map failed', e);
    $('map').textContent = 'The map can\'t load on this device.';
  }

  if (!await loadPlaces()) {
    $('note').textContent = 'The town list didn\'t load. Check your connection and reload the page.';
    return;
  }
  addLayers();

  /* Start with the town in the address, or the last one this person picked. */
  const { asked, town } = startTown();
  if (town) await chooseTown(town);
  else if (asked) $('note').textContent = 'That link doesn\'t match an Alabama town. Type your town instead.';

  keepAlertsFresh();
})();
