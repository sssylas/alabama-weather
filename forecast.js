/* What About page: the forecast, in the Weather Service's own words.
   With no town picked, it's every warning in Alabama and what the forecasters say for four parts of the state. With a town, it's that town's forecast. */
'use strict';
const NWS = 'https://api.weather.gov/', DAY = 24 * 36e5;
/* Each Weather Service office's part of Alabama. The counties come from data/counties.json, and the cities are all inside them. */
const PARTS = [
  { o: 'HUN', name: 'North Alabama', cities: 'Huntsville, Florence, Decatur', from: 'Huntsville office', also: '' },
  { o: 'BMX', name: 'Central Alabama', cities: 'Birmingham, Tuscaloosa, Montgomery, Auburn', from: 'Birmingham office', also: '' },
  { o: 'MOB', name: 'South Alabama', cities: 'Mobile, Gulf Shores, Andalusia', from: 'Mobile office', also: ' It also covers parts of Mississippi and Florida.' },
  { o: 'TAE', name: 'Southeast Alabama', cities: 'Dothan, Enterprise, Ozark', from: 'Tallahassee office', also: ' It also covers parts of Florida and Georgia.' }
];
/* The Weather Service's forecast answers with an error now and then, and is usually fine a moment later. */
const twice = url => getJSON(url).catch(() => new Promise(r => setTimeout(r, 2000)).then(() => getJSON(url)));
const weekday = d => dayKey(d) === dayKey(new Date()) ? '' : ` ${fmt(d, { weekday: 'long' })}, ${dateOf(d)}`;

/* ---------- what the forecasters say ---------- */
/* The "Key Messages" at the top of each office's forecast discussion. The words stay the same. Only the line breaks go, and times turn into Central. */
function keyMessages(text) {
  const [, when = '', body = ''] = /\.KEY MESSAGES\.*[^\n]*\n(?:\s*((?:Issued|Updated) at [^\n]*)\n)?([\s\S]*?)\n\s*&&/i.exec(text) || [], items = [];
  for (const line of body.split('\n').map(s => s.trimEnd()).filter(Boolean)) {
    const next = /^\s*[-*]\s+(.*)$/.exec(line);
    if (next || !items.length) items.push((next ? next[1] : line).trim()); else items[items.length - 1] += ` ${line.trim()}`;
  }
  return { items: items.map(s => central(s).replace(/(\d+:\d\d [AP]M) ?\/ ?\1/g, '$1')), at: issued(when) };
}
/* "Updated at 648 PM EST Wed Dec 23 2026". An office can send the same messages again hours later, so this is the time that counts. */
function issued(s) {
  const t = /at (\d{1,2})(\d\d) ([AP])M ([EC])([SD])T \w+ (\w{3}) (\d{1,2}) (\d{4})/i.exec(s);
  const month = t ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(t[6].toLowerCase()) : -1;
  if (month < 0) return null;
  return new Date(Date.UTC(+t[8], month, +t[7], t[1] % 12 + (/p/i.test(t[3]) ? 12 : 0) + (/e/i.test(t[4]) ? 5 : 6) - (/d/i.test(t[5]) ? 1 : 0), +t[2]));
}
live.parts = {};
async function loadParts() {
  await Promise.all(PARTS.map(async ({ o }) => {
    try {
      const d = await twice(`${NWS}products/types/AFD/locations/${o}/latest`), k = keyMessages(d.productText);
      if (!k.items.length) throw new Error('No key messages');
      live.parts[o] = { items: k.items, at: k.at || new Date(d.issuanceTime), got: Date.now() };
    } catch (e) { console.warn('Key messages failed', o, e); }
  }));
  live.partsTried = true;
  return PARTS.every(({ o }) => live.parts[o] && Date.now() - live.parts[o].got < 10 * REFRESH);
}
/* How old it is comes before the words, since an old one can mention a watch that has already ended. */
function written(d) {
  const h = Math.floor((Date.now() - d) / 36e5), old = h >= 6;
  return el('p', { className: old ? 'age old' : 'age', textContent: `Written at ${clock(d)}${weekday(d)}${h < 1 ? '' : `, ${h} hour${h > 1 ? 's' : ''} ago`}.${old ? ' Some of it may be out of date.' : ''}` });
}
const art = {};
function partCard({ o, name, cities, from, also }) {
  const k = live.parts[o], good = k && Date.now() - k.at < DAY;
  if (!art[o]) { art[o] = document.createElementNS(SV, 'svg'); art[o].setAttribute('aria-hidden', 'true'); stateArt(art[o], 100, 148, counties.features.filter(f => f.properties.o === o).map(f => f.properties.id)); }
  return el('article', { className: 'part' }, el('header', {}, art[o].cloneNode(true), el('div', {}, el('h3', { textContent: name }), el('p', { textContent: cities }))),
    ...(good ? [written(k.at), el('ul', {}, ...k.items.map(textContent => el('li', { textContent })))] : [el('p', { textContent: live.partsTried ? 'This forecast can\'t be loaded right now.' : 'Getting the forecast…' })]),
    el('p', { className: 'fine' }, el('a', { href: `https://www.weather.gov/${o.toLowerCase()}/`, textContent: from }), `.${also}`));
}

/* ---------- Alabama right now ---------- */
/* Every warning and watch in the state, with its counties. The ones the Weather Service marked stronger get their own line, so an emergency is never hidden in a list. */
function inAlabama() {
  const groups = new Map();
  for (const a of current()) {
    const e = a.properties.event, tag = strong(a), title = tag ? `${e}: ${tag}` : e, u = codes(a), co = counties.features.filter(f => u.includes(f.properties.id) || f.properties.z.some(z => u.includes(z))).map(f => f.properties.name);
    if (!/ (Warning|Watch)$/.test(e) || !co.length) continue;
    const g = groups.get(title) || { title, e, tag, co: new Set(), ends: new Set(), drawn: false };
    co.forEach(c => g.co.add(c)); g.ends.add(until(endOf(a))); g.drawn ||= !!a.geometry; groups.set(title, g);
  }
  const rank = g => (RANK.includes(g.e) ? RANK.indexOf(g.e) : / Warning$/.test(g.e) ? 10 : 20) * 10 + (/Emergency/.test(g.tag) ? 0 : /^(Destr|Part)/.test(g.tag) ? 1 : g.tag ? 2 : 3);
  return [...groups.values()].sort((x, y) => rank(x) - rank(y));
}
function nowRow(g) {
  const names = [...g.co].sort(), many = names.length > 10, end = g.ends.size === 1 ? `, until ${[...g.ends][0]}` : '';
  const head = el('b', {}, g.e === 'Flood Warning' ? '' : swatch(g.e), g.title), of = g.drawn ? names.length > 1 ? 'Parts of ' : 'Part of ' : '';
  return el('li', { className: / Watch$/.test(g.e) ? 'watch' : 'warning' }, many ? fold(`now ${g.title}`, el('span', {}, head, `${of}${names.length} counties${end}`), false, el('p', { textContent: `${list(names)}.` })) : el('p', {}, head, `${of}${countyWord(names)}${end}`));
}
function landing() {
  if (!counties) return;
  const fresh = live.alertsAt && Date.now() - live.alertsAt < STALE, rows = fresh ? inAlabama() : [];
  swap('now', [
    el('h2', { textContent: !live.tried ? 'Checking Alabama…' : !fresh ? 'Warnings can\'t be checked right now' : rows.length ? 'Alabama right now' : 'No warnings or watches in Alabama right now' }),
    live.tried && !fresh ? el('p', {}, ...notClear()) : '', rows.length ? el('ul', {}, ...rows.map(nowRow)) : '',
    el('p', { className: 'fine' }, el('a', { href: 'https://www.weather.gov/', textContent: 'National Weather Service' }), `. ${live.tried ? checked(fresh) : ''}`)
  ]);
  $('now').classList.toggle('unsure', !!live.tried && !fresh);
  swap('parts', PARTS.map(partCard));
}

/* ---------- the town's own forecast ---------- */
/* The About page promises that someone's own spot never leaves their device, so a spot gets the forecast for the closest town. */
const townFor = p => p.town ? { n: p.mid, c: p.c } : towns.map(t => ({ n: t.n, c: t.c, d: miles(t.c, p.c) })).sort((a, b) => a.d - b.d)[0];
async function loadTown(p) {
  try {
    const [x, y] = townFor(p).c.map(n => +n.toFixed(4)), d = await twice(`${NWS}points/${y},${x}`), f = (await twice(d.properties.forecast)).properties;
    if (!Array.isArray(f?.periods) || !f.periods.length) throw new Error('No forecast');
    p.forecast = { list: f.periods, at: new Date(f.updateTime || f.generatedAt) };
    return true;
  } catch (e) { console.warn('Forecast failed', e); return false; } finally { p.asked = true; }
}
function renderForecast() {
  const p = place, spot = townFor(p), f = p.forecast && Date.now() - p.forecast.at < DAY ? p.forecast : null, [now, ...rest] = f ? f.list.filter(x => new Date(x.endTime) > new Date()) : [];
  const temp = x => el('strong', {}, el('small', { textContent: x.isDaytime ? 'High ' : 'Low ' }), `${x.temperature}°`);
  /* The Weather Service names each part of the week, and we put its date under it. "Tonight" and "Christmas Day" get the weekday too. */
  const date = x => { const d = new Date(x.startTime), w = fmt(d, { weekday: 'long' }); return el('small', { textContent: x.name.includes(w) ? dateOf(d) : x === now ? `${w}, ${dateOf(d)}` : `${w.slice(0, 3)}, ${dateOf(d, 'short')}` }); };
  const rows = xs => el('ul', { className: 'next' }, ...xs.map(x => el('li', {}, el('span', {}, el('b', { textContent: x.name }), date(x)), el('span', { textContent: x.shortForecast }), temp(x))));
  swap('forecast', [
    el('header', {}, el('h2', { textContent: `Forecast for ${spot.n}${p.town ? '' : ', the closest town'}` }), el('a', { href: `https://forecast.weather.gov/MapClick.php?lat=${spot.c[1].toFixed(4)}&lon=${spot.c[0].toFixed(4)}`, textContent: 'National Weather Service' })),
    ...(now ? [
      el('article', { className: 'first' }, el('div', {}, el('h3', {}, now.name, date(now)), temp(now)), el('p', { textContent: now.detailedForecast || now.shortForecast })),
      rows(rest.slice(0, 4)), rest.length > 4 ? fold('week', 'The rest of the week', false, rows(rest.slice(4))) : '',
      el('p', { className: 'fine', textContent: `Updated ${clock(f.at)}${weekday(f.at)}, Central time.` })
    ] : [el('p', { textContent: p.asked ? 'The forecast can\'t be checked right now. Trying again every minute.' : 'Getting the forecast…' })])
  ]);
}

/* Again every 10 minutes, or in a minute if something is missing. Only what's on the page is asked for. */
let forecastTimer = 0, forecastAt = 0;
async function refreshForecast() {
  clearTimeout(forecastTimer); forecastAt = Date.now();
  const p = place, good = p ? await loadTown(p) : await loadParts();
  if (p !== place) return;
  render();
  clearTimeout(forecastTimer); forecastTimer = setTimeout(refreshForecast, (good ? 10 : 1) * REFRESH);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && forecastAt && Date.now() - forecastAt > 10 * REFRESH) refreshForecast(); });
