/* Practice page: a new made-up warning every round. Is your town in it? It gets harder as you get them right. */
'use strict';
const PURPLE = '#c79bff';
let round = null, level = 0, good = 0, run = 0, best = +store.get('best') || 0;
const TIP = ['This is zoomed in on your part of the state.', 'This is the whole state, like on TV.', 'Three at once, like on a busy storm day.'];
const a = kind => `a ${KINDS[kind].name}`;

/* ---------- a round ---------- */
function stop() {
  round = null; document.body.classList.remove('trying');
  $('paused').hidden = !strip();
  $('intro').hidden = false; $('game').hidden = $('banner').hidden = true;
  if (map?.getSource('county')) { draw(); setPin(null); map.resize(); frame(BOUNDS, 9); }
}
function next() {
  if (!place || strip()) return stop();
  round = makeRound(place, level);
  if (!round) { stop(); $('note').textContent = 'That one didn\'t work. Pick your town again to keep going.'; return; }
  round.open = true;
  const [s] = round.shapes, many = round.shapes.length > 1;
  document.body.classList.add('trying');
  $('intro').hidden = $('after').hidden = $('reply').hidden = true; $('count').textContent = '';
  $('game').hidden = $('choices').hidden = $('banner').hidden = false;
  $('ask').textContent = many ? `Which warning is ${place.name} in?` : `Is ${place.name} in this ${KINDS[s.kind].name}?`;
  $('tip').textContent = many ? TIP[2] : s.kind === 'watch' ? 'A watch covers whole counties.' : TIP[round.close ? 0 : 1];
  $('choices').replaceChildren(...(many ? [...round.shapes.map(x => [x.letter, x.letter]), ['None', 'none'], ['Not sure', '']] : [['Yes', 'yes'], ['No', 'no'], ['Not sure', '']]).map(([text, say]) => {
    const b = el('button', { type: 'button', textContent: text }); b.onclick = () => answer(say); return b;
  }));
  const [x, y] = place.c, dx = rnd(-.45, .45), dy = rnd(-.35, .35);
  /* Town is never right in the middle of the close-up, since that would give it away. */
  round.view = round.close ? [[x + dx - 1.05, y + dy - .8], [x + dx + 1.05, y + dy + .8], ...s.geom.coordinates[0]] : BOUNDS;
  show();
}
function answer(say) {
  if (!round?.open) return;
  const ok = say === round.right;
  round.open = false;
  if (ok) { run++; if (++good >= 2 && level < 2) { level++; good = 0; } if (run > best) { best = run; store.set('best', best); } }
  else { run = good = 0; level = Math.max(0, level - 1); }
  $('reply').className = ok ? 'right' : 'wrong';
  $('reply').textContent = `${ok ? 'Right. ' : say ? 'Not this time. ' : ''}${why()}`;
  $('count').textContent = `${run >= 5 ? `${run} in a row. You can read a warning map.` : run > 1 ? `${run} in a row.` : ''}${best > run && best > 1 ? ` Your best is ${best} in a row.` : ''}`.trim();
  $('choices').hidden = true; $('after').hidden = $('reply').hidden = false;
  show();
  if (matchMedia('(max-width: 800px)').matches) $('reply').scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
}
/* Says where the town was, and what you'd do if it were real. */
function why() {
  const hit = round.shapes.find(s => s.inside), t = place.name, act = hit && ` In a real one, ${KINDS[hit.kind].act}.`;
  const [s] = round.shapes, homes = place.co.map(cName), two = homes.length > 1;
  if (s.kind === 'watch') {
    const it = `${t} is in ${countyWord(homes)}, and `;
    if (hit) return `${it}${two ? 'they\'re' : 'that county is'} in the watch.${act}`;
    const [id, way] = place.co.flatMap(id => counties.byId[id].properties.nb).find(x => s.ids.includes(x[0]));
    return `${it}${two ? 'they aren\'t' : 'that county isn\'t'} in the watch. ${cName(id)} County, just ${way}, is.`;
  }
  if (hit) return `${hit.part ? `The middle of ${t}` : t} is in ${hit.letter ? `${hit.letter}, ${a(hit.kind)}` : 'it'}.${act}`;
  const near = round.shapes.map(x => ({ ...x, e: edgeFrom(place.c, x.geom) })).sort((x, y) => x.e.d - y.e.d)[0];
  const shared = place.co.find(id => cover({ shape: polysOf(counties.byId[id].geometry) }, near.geom));
  return `${t} is outside ${near.letter ? `all three. The closest is ${near.letter}, ` : 'it. The closest edge is '}about ${mi(near.e.d)} ${near.e.way}.${shared ? ` It covers part of ${cName(shared)} County, but not ${t}. That's why the shape matters more than the county name.` : ''}`;
}

/* ---------- map ---------- */
const dots = l => ({ type: 'FeatureCollection', features: l.map(([name, x, y]) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: [x, y] } })) });
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;
  /* Like a TV map: no streets, only counties and a few cities. */
  for (const l of map.getStyle().layers) if (l.type !== 'background' && l.id !== 'water') map.setLayoutProperty(l.id, 'visibility', 'none');
  map.setPaintProperty('background', 'background-color', '#26385a'); map.setPaintProperty('water', 'fill-color', '#142139');
  map.addSource('county', { type: 'geojson', data: counties });
  for (const s of ['town', 'warn', 'label', 'city']) map.addSource(s, { type: 'geojson', data: empty });
  map.addSource('names', { type: 'geojson', data: dots(counties.features.map(f => [`${f.properties.name} County`, ...f.properties.c])) });
  map.addLayer({ id: 'land', type: 'fill', source: 'county', paint: { 'fill-color': '#38507a' } });
  map.addLayer({ id: 'home', type: 'fill', source: 'county', filter: ['in', ['get', 'id'], ['literal', []]], paint: { 'fill-color': '#fff', 'fill-opacity': .18 } });
  map.addLayer({ id: 'county-line', type: 'line', source: 'county', paint: { 'line-color': '#c3cfe2', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .8, 12, 2] } });
  map.addLayer({ id: 'warn-fill', type: 'fill', source: 'warn', paint: { 'fill-color': PURPLE, 'fill-opacity': ['get', 'fill'] } });
  map.addLayer({ id: 'warn-line', type: 'line', source: 'warn', paint: { 'line-color': PURPLE, 'line-width': ['get', 'wide'] } });
  map.addLayer({ id: 'town-line', type: 'line', source: 'town', paint: { 'line-color': '#ffc24d', 'line-width': 2.5 } });
  const text = (id, source, size, color, more = {}, zoom = {}) => map.addLayer({ id, type: 'symbol', source, ...zoom, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': size, ...more }, paint: { 'text-color': color, 'text-halo-color': HALO, 'text-halo-width': 1.8 } });
  map.addLayer({ id: 'city-dot', type: 'circle', source: 'city', paint: { 'circle-radius': 4.5, 'circle-color': '#fff', 'circle-stroke-color': HALO, 'circle-stroke-width': 1.5 } });
  text('county-name', 'names', ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16], '#dfe7f3', { 'text-max-width': 7 }, { minzoom: 6.2 });
  text('city', 'city', 14, '#fff', { 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .6, 'text-justify': 'auto' });
  text('label', 'label', ['case', ['==', ['length', ['get', 'name']], 1], 24, 15], '#ecdcff', { 'text-allow-overlap': true, 'text-anchor': ['case', ['==', ['length', ['get', 'name']], 1], 'center', 'bottom'] });
  round ? show() : stop();
}
/* The town's own name, county and pin stay off the map until the question is answered. */
function draw() {
  const told = !!round && !round.open, shapes = round?.shapes || [], fs = features => ({ type: 'FeatureCollection', features });
  map.getSource('warn').setData(fs(shapes.flatMap(s => (s.ids ? s.ids.map(id => counties.byId[id].geometry) : [s.geom]).map(geometry => ({ type: 'Feature', properties: { fill: told && shapes.length > 1 && !s.inside ? .1 : .26, wide: s.ids ? 1.5 : 3 }, geometry })))));
  /* Letters go in the middle. The word goes above the shape, so it doesn't cover the counties inside. */
  map.getSource('label').setData(dots(shapes.map(s => [s.letter || 'PRACTICE', ...(s.letter ? s.c : polysOf(s.geom).flatMap(p => p[0]).reduce((a, b) => b[1] > a[1] ? b : a))])));
  map.getSource('city').setData(dots(CITIES.filter(c => told || c[0] !== place?.name)));
  map.getSource('town').setData(told && place.shape ? { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: place.shape } } : empty);
  map.setFilter('home', ['in', ['get', 'id'], ['literal', told ? place.co : []]]);
  map.setLayoutProperty('county-name', 'visibility', told || round?.close ? 'visible' : 'none');
}
function show() {
  if (!map?.getSource('county')) return;
  map.resize(); draw(); setPin(round.open ? null : place.c);
  if (round.open) return frame(round.view, 9, !round.close);
  const s = round.shapes.find(x => x.inside) || round.shapes.map(x => ({ ...x, d: edgeFrom(place.c, x.geom).d })).sort((x, y) => x.d - y.d)[0];
  frame([place.c, ...countyBox(place.co), ...polysOf(s.geom).flatMap(p => p[0])], 9);
}
const countyBox = ids => ids.flatMap(id => polysOf(counties.byId[id].geometry).flatMap(p => p[0]));

/* ---------- start ---------- */
async function chooseTown(t) {
  const p = asPlace(t);
  $('note').textContent = '';
  if (!await outline(p)) $('note').textContent = `The outline for ${p.name} didn't load, so only its center is being checked.`;
  place = p; remember(p.s); level = good = run = 0;
  $('q').value = p.name;
  history.replaceState(null, '', `?town=${p.s}`);
  next();
}
$('next').onclick = () => { next(); if (matchMedia('(max-width: 800px)').matches) scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' }); };
/* A real warning for the town stops practice, so nobody mixes up the two. */
function onAlerts() { const hit = strip(); if (hit && round) stop(); else if (!hit && !round && place) next(); }
(async () => {
  setupSearch();
  try { startMap(() => { }, addLayers); } catch (e) { console.warn('Map failed', e); $('map').textContent = 'The map can\'t load on this device.'; }
  if (!await loadPlaces()) { $('note').textContent = 'The town list didn\'t load. Check your connection and reload the page.'; return; }
  addLayers();
  const { asked, town } = startTown();
  if (town) await chooseTown(town); else if (asked) $('note').textContent = 'That link doesn\'t match an Alabama town. Type your town instead.';
  keepAlertsFresh();
})();
