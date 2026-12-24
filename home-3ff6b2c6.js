/* What About page: the answer for a town, and the live map. */
'use strict';
/* If anything goes wrong while checking, say so. An old "no warnings" must never stay on screen. */
function render() {
  if (!place) return landing();
  try { renderStatus(); } catch (e) { console.error('Check failed', e); $('alerts').replaceChildren(); $('facts').replaceChildren(); $('tag').textContent = $('also').textContent = ''; cantCheck(); }
  try { renderToday(); renderStorms(); $('m').hidden = $('chart').hidden = false; $('storms-off').hidden = true; }
  catch (e) { console.error('Storms failed', e); drawn = ''; $('today').replaceChildren(); $('m').hidden = $('chart').hidden = $('later').hidden = true; $('storms-off').hidden = false; }
  renderForecast();
  /* During a warning the live map comes right after it, before any other alerts and the outlook. */
  const warned = $('status').className === 'warning', spot = $(warned ? 'live' : 'facts');
  $('answer').classList.toggle('warned', warned);
  if (spot.nextElementSibling !== $('alerts')) spot.after($('alerts'));
  $('answer').classList.toggle('unsure', $('status').className === 'unknown');
}
function cantCheck() {
  $('status').className = 'unknown';
  $('headline').textContent = 'Warnings can\'t be checked right now';
  $('advice').replaceChildren(...notClear());
  $('updated').textContent = checked(false);
}
const notClear = () => ['This does not mean you\'re in the clear. Check ', el('a', { href: 'https://www.weather.gov/', textContent: 'weather.gov' }), ', local TV or a weather radio.'];
const checked = fresh => fresh ? `Checked at ${clock(live.alertsAt)}. Rechecks every minute.` : live.alertsAt ? `Last checked at ${clock(live.alertsAt)}. Trying again every minute.` : 'Trying again every minute.';
/* A square in the warning's color on the live map, so it's clear which shape is which. */
const swatch = e => { if (!EVENTS[e]) return ''; const i = el('i'); i.style.background = EVENTS[e]; return i; };
/* Only touch the page when something changed, so the minute-by-minute check never moves what someone is reading. */
function swap(id, kids) {
  const next = el('div', {}, ...kids);
  if (next.innerHTML !== $(id).innerHTML) $(id).replaceChildren(...next.childNodes);
}
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
/* Names every other warning and watch in the red box, since on a phone the list of them is below the map. */
function alsoHere([first, ...rest]) {
  const names = [...new Set(rest.filter(e => / (Warning|Watch)$/.test(e)))].map(e => { const n = rest.filter(x => x === e).length; return e === first ? (n > 1 ? `${n} more ${e}s` : `another ${e}`) : n > 1 ? `${n} ${e}${/ch$/.test(e) ? 'es' : 's'}` : e; });
  return names.length ? `Also in effect here: ${list(names)}.` : '';
}
function renderStatus() {
  $('practice').hidden = !place.town || urgent();
  const status = $('status'), fresh = live.alertsAt && Date.now() - live.alertsAt < STALE;
  if (!live.tried) {
    status.className = ''; put('headline', `Checking ${place.mid}…`); put('advice', ''); put('also', ''); put('updated', ''); put('tag', '');
    $('facts').replaceChildren(); $('alerts').replaceChildren();
    return;
  }
  if (!fresh) { put('also', ''); $('facts').replaceChildren(); $('alerts').replaceChildren(); put('tag', ''); cantCheck(); return; }
  const found = alertsFor(place), top = found[0], warn = top && / Warning$/.test(top.a.properties.event), near = closeBy(place, found);
  for (const { a } of found) if (watchNo(a)) loadWatch(watchNo(a));
  if (warn) {
    const e = top.a.properties.event;
    status.className = 'warning';
    put('tag', strong(top.a));
    put('headline', `${e} for ${top.part ? `part of ${top.part}` : place.mid}`);
    put('advice', `${facts(place, top.a).told || 'Check the details from the National Weather Service.'} In effect until ${until(endOf(top.a))}.`);
    put('also', alsoHere(found.map(x => x.a.properties.event)));
  } else {
    status.className = '';
    put('tag', ''); put('also', '');
    put('headline', `No warnings for ${place.town ? shortName(place.name) : 'your spot'} right now`);
    const watch = found.some(x => / Watch$/.test(x.a.properties.event)), but = [near.length && `${near.length > 1 ? 'warnings' : 'a warning'} close by`, watch && 'a watch for here'].filter(Boolean);
    put('advice', but.length ? `But there ${near.length > 1 ? 'are' : 'is'} ${list(but)}.` : '');
  }
  put('updated', checked(true));
  swap('facts', warn ? [fold(`${keyOf(top.a)} top`, 'More about this warning', false, ...inside(place, top.a, 'top'))] : []);
  /* The rest fold up: your other warnings, then warnings close by, then watches and advisories. */
  const kind = e => / Warning$/.test(e) ? 'warning' : / Watch$/.test(e) ? 'watch' : '';
  const bar = (cls, a, title, when, line, ...more) => el('li', { className: cls }, fold(keyOf(a), [el('span', {}, el('b', {}, swatch(a.properties.event), title), when), line ? el('span', { className: 'fine', textContent: line }) : ''], false, ...more, ...inside(place, a, cls === 'near' ? 'near' : '')));
  const rest = found.slice(warn ? 1 : 0).map(({ a, part }) => {
    const e = a.properties.event, tag = strong(a);
    return { cls: kind(e), li: bar(kind(e), a, tag ? `${e}: ${tag}` : e, `Until ${until(endOf(a))}${part ? `, for part of ${part}` : ''}`, gistOf(place, a)) };
  });
  const by = near.slice(0, 3).map(({ a, d, way, co }) => {
    const e = a.properties.event, tag = strong(a), more = [covers(a), stormSpot(place, a)].filter(Boolean).join(' ');
    return bar('near', a, `${e} close by${tag ? `: ${tag}` : ''}`, d < 3 ? `Right next to ${place.mid}, to the ${way}` : `About ${mi(d)} ${way}`, `${co.length ? `It's in ${list(co.map(cName))} County too, but ${place.mid}` : place.name} is outside the warned area right now.`, more ? el('p', { textContent: more }) : '');
  });
  if (near.length > 3) by.push(el('li', { className: 'near', textContent: `${near.length - 3} more ${near.length > 4 ? 'warnings' : 'warning'} close by. See the live map.` }));
  swap('alerts', [...rest.filter(x => x.cls === 'warning').map(x => x.li), ...by, ...rest.filter(x => x.cls !== 'warning').map(x => x.li)]);
}
/* The storm risk in one line under the headline, so "No warnings right now" is never the only thing on a phone's first screen.
   A later day gets a line too when its risk is higher than today's. During a warning it stays out of the red box: a low number there
   reads like good news, and it says nothing about flooding. The chart still has it. */
function renderToday() {
  if ($('status').className === 'warning') return swap('today', []);
  const days = [0, 1, 2].map(dayInfo), n = i => days[i].r?.n || 0, later = n(2) > n(1) ? 2 : 1;
  const line = i => {
    const d = days[i], risk = !d.t ? (live.riskTried ? 'Storm outlook can\'t be checked right now' : 'Checking the storm outlook…') : !d.r ? 'No severe storm risk in the outlook' : d.r.n ? `${d.r.name} risk, level\u00a0${d.r.n}\u00a0of\u00a05` : 'General thunderstorm area, not a severe risk area';
    const i5 = el('i', { textContent: n(i) || '\u2013', className: n(i) ? 'on' : '' }); i5.setAttribute('aria-hidden', 'true'); if (n(i)) i5.style.background = COLORS[n(i)];
    return el('p', {}, i5, el('span', {}, el('b', { textContent: `${d.dated}: ` }), risk));
  };
  swap('today', [line(0), ...(n(later) > n(0) ? [line(later)] : [])]);
}
function riskFor(p, features) {
  let best = null;
  for (const f of features) {
    const l = f.properties.LABEL, n = l === 'TSTM' ? 0 : LEVELS[l]?.[0];
    if (n === undefined || (best && best.n >= n)) continue;
    if (cover(p, f.geometry)) best = { n, name: n ? LEVELS[l][1] : '' };
  }
  return best;
}
/* ---------- choosing a place ---------- */
function describe(p) {
  const names = p.co.map(cName);
  const c = CITIES.map(x => ({ n: x[0], p: [x[1], x[2]], d: miles([x[1], x[2]], p.c) })).sort((a, b) => a.d - b.d)[0];
  $('where').replaceChildren(p.town ? `${p.name} is in ` : 'You\'re in ', el('b', { textContent: countyWord(names) }), p.town ? '.' : `, about ${mi(c.d)} ${heading(c.p, p.c)} of ${c.n}.`);
  $('remember').textContent = p.tips?.line || '';
  /* The three closest big cities, like a mileage sign. */
  $('far').replaceChildren(...CITIES.map(x => ({ n: x[0], p: [x[1], x[2]], d: miles([x[1], x[2]], p.c) })).filter(x => x.n !== p.name && x.d > 3).sort((a, b) => a.d - b.d).slice(0, 3).map(x => el('li', {}, el('span', { textContent: x.n }), el('span', { textContent: `${mi(x.d)} ${heading(p.c, x.p)}` }))));
  const w = counties.byId[p.co[0]].properties.w;
  $('west').replaceChildren(el('q', { textContent: PATHS.said }), ' (', el('a', { href: PATHS.url, textContent: 'Storm Prediction Center' }), `) On a TV map, ${w.length ? `${list(w)} ${w.length > 1 ? 'counties are' : 'County is'}` : 'Mississippi is'} to your west or southwest.`);
}
/* The city goes right in the headline, so its letters shrink until the whole name fits in the box. */
function fitName() {
  const q = $('q'); q.style.fontSize = '';
  const css = getComputedStyle(q), size = parseFloat(css.fontSize), room = q.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  pen.font = `${css.fontWeight} ${size}px ${css.fontFamily}`;
  const long = pen.measureText(q.value || q.placeholder).width * 1.04;
  if (long > room && room > 0) q.style.fontSize = `${Math.max(17, Math.floor(size * room / long))}px`;
}
addEventListener('resize', fitName);
$('q').addEventListener('input', fitName);
document.fonts?.ready.then(fitName);
let pick = 0;
async function choose(p, move = true) {
  const mine = ++pick;
  if (p.town) {
    if (!await outline(p)) $('note').textContent = `The outline for ${p.name} didn't load, so only its center is being checked.`;
    if (mine !== pick) return;
  }
  place = p;
  /* The county is on the next line, so the two Mount Olives don't need it in their name here. */
  const plain = p.town ? shortName(p.name) : 'this spot';
  $('h-town').textContent = `${plain}?`;
  $('h-county').textContent = countyWord(p.co.map(cName));
  $('q').value = p.town ? p.name : ''; $('q').placeholder = p.town ? 'your city' : 'this spot'; fitName();
  $('intro').hidden = true; $('all').hidden = false; $('answer').classList.remove('none');
  $('copy').hidden = !p.town;
  remember(p.town ? p.s : null);
  history.replaceState(null, '', p.town ? `?town=${p.s}` : location.pathname);
  document.title = p.town ? `What about ${p.name}? Alabama weather by town` : 'What about my town? Alabama weather by town';
  day = 0; picked = null; describe(p); refreshForecast(); render(); map?.resize(); drawAlerts(); drawRisk(); showPlace(move);
}
function chooseTown(t) { $('note').textContent = ''; return choose(asPlace(t)); }
function chooseSpot(c, move) {
  const f = countyAt(c);
  if (!f) { $('note').textContent = 'That spot is outside Alabama. This site only covers Alabama.'; return; }
  $('note').textContent = '';
  const z = f.properties.z;
  const inside = z.length > 1 ? z.filter(id => inPolys(c, counties.zones[id])) : z;
  choose({ town: false, name: 'This spot', mid: 'this spot', c, co: [f.properties.id], z: inside.length ? inside : z }, move);
}
$('gps').onclick = () => {
  if (!navigator.geolocation) { $('note').textContent = 'This browser can\'t share your location. Type your town instead.'; return; }
  $('note').textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(
    g => chooseSpot([g.coords.longitude, g.coords.latitude], true),
    () => { $('note').textContent = 'Your location isn\'t available. Type your town, or tap your spot on the map.'; },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(new URL(`town/${place.s}/`, location.href).href); $('copy').textContent = 'Link copied'; }
  catch { $('copy').textContent = 'Copy it from the address bar'; }
  setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2500);
};

/* ---------- map layers ---------- */
const mine = ['risk', 'warn', 'county', 'town'];
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;
  const label = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
  for (const s of mine) map.addSource(s, { type: 'geojson', data: s === 'county' ? counties : empty });
  map.addSource('names', { type: 'geojson', data: { type: 'FeatureCollection', features: counties.features.map(f => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: { type: 'Point', coordinates: f.properties.c } })) } });
  const add = l => map.addLayer(l, label);
  const dots = new Uint8Array(12 * 12 * 4);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if ((x + y) % 12 < 2) dots.set([21, 24, 30, 150], (y * 12 + x) * 4);
  map.addImage('stripes', { width: 12, height: 12, data: dots });
  add({ id: 'risk-fill', type: 'fill', source: 'risk', filter: ['!', ['>', ['get', 'big'], 0]], layout: { visibility: 'none', 'fill-sort-key': ['get', 'n'] }, paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .5 } });
  add({ id: 'risk-big', type: 'fill', source: 'risk', filter: ['>', ['get', 'big'], 0], layout: { visibility: 'none' }, paint: { 'fill-pattern': 'stripes' } });
  add({ id: 'risk-line', type: 'line', source: 'risk', filter: ['!', ['>', ['get', 'big'], 0]], layout: { visibility: 'none' }, paint: { 'line-color': ['get', 'line'], 'line-width': 2 } });
  add({ id: 'county-on', type: 'fill', source: 'county', filter: ['in', ['get', 'id'], ['literal', []]], paint: { 'fill-color': '#fff', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, .2, 12, .04] } });
  add({ id: 'county-line', type: 'line', source: 'county', paint: { 'line-color': '#c3cfe2', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .7, 12, 2], 'line-opacity': .75 } });
  add({ id: 'town-line', type: 'line', source: 'town', paint: { 'line-color': '#ffc24d', 'line-width': 2.5 } });
  add({ id: 'warn-fill', type: 'fill', source: 'warn', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'fill'] } });
  add({ id: 'warn-line', type: 'line', source: 'warn', filter: ['get', 'drawn'], paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'wide'] } });
  map.addLayer({ id: 'county-name', type: 'symbol', source: 'names', minzoom: 6.4, maxzoom: 11, layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16] }, paint: { 'text-color': '#fff', 'text-halo-color': HALO, 'text-halo-width': 1.6 } });
  map.on('moveend', () => { if ($('show').value === 'warn') key(); });
  drawAlerts(); drawRisk(); showPlace(true); toggle();
}
const EVENTS = { 'Tornado Warning': '#ff3b41', 'Extreme Wind Warning': '#d9642b', 'Severe Thunderstorm Warning': '#ffa31a', 'Flash Flood Warning': '#2fcf6a', 'Tornado Watch': '#ffe14d', 'Severe Thunderstorm Watch': '#ff9fd0', 'Flood Warning': '#3fd6d6' };
function drawAlerts() {
  if (!map?.getSource('warn')) return;
  const fs = [], all = live.alertsAt && Date.now() - live.alertsAt < STALE ? everywhere() : [], one = picked && all.some(a => keyOf(a) === picked);
  /* River flood warnings can cover the state for days, so the map only draws the ones for this place. */
  const mine = place ? alertsFor(place).map(x => x.a) : [];
  for (const a of all) {
    const pick = one && keyOf(a) === picked, fill = one ? (pick ? .4 : .08) : a.geometry ? .25 : .3, wide = pick ? 6 : one ? 1.5 : 3.5;
    const color = EVENTS[a.properties.event];
    if (!color || (a.properties.event === 'Flood Warning' && !mine.includes(a))) continue;
    if (a.geometry) fs.push({ type: 'Feature', properties: { color, fill, wide, pick, drawn: true }, geometry: a.geometry });
    else for (const u of codes(a)) if (counties.byId[u]) fs.push({ type: 'Feature', properties: { color, fill, wide, pick, drawn: false }, geometry: counties.byId[u].geometry });
  }
  /* The most urgent is drawn last, so nothing covers it. */
  const kinds = Object.keys(EVENTS).map(e => EVENTS[e]), low = f => -kinds.indexOf(f.properties.color);
  fs.sort((x, y) => x.properties.pick - y.properties.pick || x.properties.drawn - y.properties.drawn || low(x) - low(y));
  shown = Object.keys(EVENTS).map(e => [e, all.filter(a => a.properties.event === e && (e !== 'Flood Warning' || mine.includes(a)))]).filter(x => x[1].length);
  map.getSource('warn').setData({ type: 'FeatureCollection', features: fs });
  key();
}
/* The key only lists what's on the part of the map that's showing, and says where each one is. */
const onMap = a => a.geometry ? inView(a.geometry) : codes(a).some(u => counties.byId[u] && inView(counties.byId[u].geometry));
let shown = [], picked = null; /* the warning opened with "Show it on the map" */
/* What the big map shows: warn, none, cat (the risk level) or one threat. Outlook maps follow the day picked in the answer. */
let want = 'warn';
const onOutlook = () => !['warn', 'none'].includes($('show').value);
function menu() {
  const kinds = DAYS[Math.max(0, dayInfo(day).j)], has = k => rows.some(r => r[0] === k);
  const rows = [['warn', 'Storm warnings'], ['cat', 'Storm risk, 1 to 5'], ...kinds.map(k => [k, `${KINDS[k].name} chance`]), ['none', 'Just the map']];
  $('show').replaceChildren(...rows.map(([value, textContent]) => el('option', { value, textContent })));
  $('show').value = has(want) ? want : has('prob') ? 'prob' : 'cat';
}
/* The areas to draw, or null when they can't be checked. */
function outlookAreas() {
  const k = $('show').value, d = dayInfo(day), fs = !d.t ? null : k === 'cat' ? live.risk[d.j] : areasOf(d.j, k);
  return fs && fs.filter(f => k === 'cat' ? LEVELS[f.properties.LABEL] : pctOf(f) || bigOf(f)).map(f => {
    const l = LEVELS[f.properties.LABEL], big = bigOf(f);
    return { type: 'Feature', properties: { big, n: l ? l[0] : pctOf(f), color: l ? COLORS[l[0]] : color(f.properties.fill, '#c5a392'), line: l ? '#4b5a75' : color(f.properties.stroke, '#8b4726') }, geometry: f.geometry };
  });
}
function drawRisk() {
  menu();
  if (map?.getSource('risk')) map.getSource('risk').setData({ type: 'FeatureCollection', features: onOutlook() ? outlookAreas() || [] : [] });
  key();
}
function key() {
  const k = $('show').value, item = (c, t, cls = '') => { const i = el('i', { className: cls }); if (c) i.style.background = c; return el('li', {}, i, t); }, say = t => el('li', { textContent: t });
  if (k === 'none') { $('key').replaceChildren(); return; }
  if (k === 'warn') {
    const undrawn = current().some(a => a.properties.event === 'Flood Warning'); /* the map leaves out other towns' river floods, so don't say there are none */
    const here = shown.map(([e, as]) => [e, as.filter(onMap)]).filter(x => x[1].length);
    $('key').replaceChildren(...(here.length ? here.map(([e, as]) => item(EVENTS[e], `${e} ${whereIn(as)}`)) : [say(Date.now() - live.alertsAt >= STALE ? 'Can\'t check right now' : shown.length ? 'None on this part of the map' : undrawn ? place ? 'No storm warnings right now. Flood warnings only show here when they\'re for your town.' : 'No storm warnings right now. The flood warnings are listed above.' : 'None in the state right now')]));
    return;
  }
  const fs = outlookAreas(), name = el('li', { className: 'when', textContent: dayInfo(day).dated });
  const rows = !fs ? [say(live.riskTried && (k === 'cat' || live.threatTried) ? 'Can\'t check right now' : 'Checking…')]
    : k === 'cat' ? Object.values(LEVELS).map(([n, t]) => item(COLORS[n], `${n} ${t}`))
    : [...fs.filter(f => f.properties.n).sort((a, b) => a.properties.n - b.properties.n).map(f => item(f.properties.color, `${f.properties.n}%`)), ...(fs.some(f => f.properties.big) ? [item('', 'Intensity level', 'stripes')] : [])];
  $('key').replaceChildren(name, ...(rows.length ? rows : [say('No risk areas on this map')]));
}
function toggle() {
  drawRisk();
  if (!map?.getLayer('risk-fill')) return;
  const v = on => on ? 'visible' : 'none';
  for (const l of ['risk-fill', 'risk-line', 'risk-big']) map.setLayoutProperty(l, 'visibility', v(onOutlook()));
  for (const l of ['warn-fill', 'warn-line']) map.setLayoutProperty(l, 'visibility', v($('show').value === 'warn'));
}
/* Outlook areas are bigger than counties, so step back far enough to see where the town sits in them. */
const wholeState = () => { if (map) frame([[VIEW.w, VIEW.s], [VIEW.e, VIEW.n]], 9); };
$('show').onchange = () => { picked = null; drawAlerts(); want = $('show').value; toggle(); if (onOutlook()) wholeState(); };
/* The warned area and the town together, so it's clear how they sit. */
function showWarning(a) {
  want = 'warn'; picked = keyOf(a); toggle(); drawAlerts();
  const spots = a.geometry ? polysOf(a.geometry).flatMap(p => p[0]) : codes(a).filter(u => counties.byId[u]).flatMap(u => polysOf(counties.byId[u].geometry).flatMap(p => p[0]));
  if (map && spots.length) frame([...spots, place.c], 11);
  toMap();
}
const toMap = () => $('mapwrap').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: phone.matches ? 'center' : 'nearest' });
function showThreat(k) {
  want = k; toggle(); wholeState();
  toMap();
}
function showPlace(move) {
  if (!place || !map?.getSource('town')) return;
  setPin(place.c);
  map.setFilter('county-on', ['in', ['get', 'id'], ['literal', place.co]]);
  map.getSource('town').setData(place.shape ? { type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: place.shape } } : empty);
  if (!move) return;
  if (place.town) frame(place.co.flatMap(id => counties.byId[id].geometry.coordinates.flatMap(p => p[0])), 10);
  else map.flyTo({ center: place.c, zoom: 15, duration: still.matches ? 0 : 1800 });
}

/* ---------- start ---------- */
function onAlerts() { render(); drawAlerts(); }
function onRisk() { render(); drawRisk(); }
(async () => {
  setupSearch();
  try { startMap(c => { if (counties) chooseSpot(c, false); }, addLayers, true); }
  catch (e) { console.warn('Map failed', e); $('map').textContent = 'The map can\'t load on this device. Town search still works.'; }
  if (!await loadPlaces()) { $('note').textContent = 'The town list didn\'t load. Check your connection and reload the page.'; return; }
  addLayers();
  const { asked, town } = startTown();
  if (asked && !town) $('note').textContent = 'That link doesn\'t match an Alabama town. Type your town instead.';
  if (town) chooseTown(town); else { render(); refreshForecast(); }
  keepAlertsFresh();
  keepStormsFresh();
  refreshNext(); setInterval(refreshNext, REFRESH);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshNext(); });
})();
