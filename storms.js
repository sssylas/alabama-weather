/* What About page: the Storm Prediction Center's risk level and tornado, wind and hail maps, with the town marked on them.
   Every number, area and color comes from their files. This file only finds the town on them and says where it sits. */
'use strict';
const THREAT = (d, k) => `https://www.spc.noaa.gov/products/outlook/day${d}otlk_${k}.lyr.geojson`;
/* What counts as severe (what) comes from the Storm Prediction Center's FAQ. */
const KINDS = {
  torn: { name: 'Tornado', area: 'tornado', min: 2, what: '', top: 3 },
  wind: { name: 'Damaging wind', area: 'damaging wind', min: 5, what: 'Wind gusts of 58 mph or greater.', top: 3 },
  hail: { name: 'Large hail', area: 'large hail', min: 5, what: 'Hail at least 1 inch in diameter.', top: 2 },
  prob: { name: 'Any severe weather', area: 'severe weather', min: 5, what: 'Tornado, damaging wind or large hail. This far out, there\'s one map for everything.', top: 2 }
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

/* ---------- the small maps ---------- */
/* Alabama and its neighbors, in the Storm Prediction Center's own colors. */
const VIEW = { w: -89.75, e: -83.65, s: 29.95, n: 35.6, x: 32, y: 38 };
const px = ([x, y]) => [(x - VIEW.w) * VIEW.x, (VIEW.n - y) * VIEW.y];
const WIDE = (VIEW.e - VIEW.w) * VIEW.x, TALL = (VIEW.n - VIEW.s) * VIEW.y;
const NEXT = { MS: [-89.2, 32.9], TN: [-86.9, 35.33], GA: [-84.25, 32.9], FL: [-84.9, 30.35] };
const color = (c, other) => /^#[0-9a-f]{6}$/i.test(c) ? c : other;
const path = polys => polys.map(p => p.map(r => `M${r.map(q => px(q).map(n => n.toFixed(1)).join(',')).join('L')}Z`).join('')).join('');
function sv(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}
/* A clear spot for each percentage: the point deepest inside its own band, away from the town's label. */
function bandLabels(areas, town) {
  const pts = [];
  for (let x = 17; x < WIDE - 15; x += 9) for (let y = 12; y < TALL - 8; y += 9) {
    const c = [VIEW.w + x / VIEW.x, VIEW.n - y / VIEW.y];
    pts.push({ x, y, n: Math.max(0, ...areas.filter(f => inPolys(c, polysOf(f.geometry))).map(pctOf)) });
  }
  return [...new Set(pts.map(p => p.n))].filter(Boolean).map(n => {
    const room = p => Math.min(p.x, WIDE - p.x, p.y, TALL - p.y, ...pts.filter(q => q.n !== n).map(q => Math.hypot(q.x - p.x, q.y - p.y)));
    const free = pts.filter(p => p.n === n && !(p.x > town.x0 - 14 && p.x < town.x1 + 14 && Math.abs(p.y - town.y) < 22));
    const best = free.map(p => ({ ...p, r: room(p) })).sort((a, b) => b.r - a.r)[0];
    return best && best.r >= 9 ? best : null;
  }).filter(Boolean);
}
/* The town's name goes right of its dot, or left, or above it, wherever it fits. */
const pen = document.createElement('canvas').getContext('2d');
function nameSpot(x, y, name) {
  pen.font = `800 13px ${getComputedStyle(document.body).fontFamily}`;
  const long = pen.measureText(name).width + 3;
  if (x + 9 + long < WIDE - 2) return { x: x + 9, y, long };
  if (x - 9 - long > 2) return { x: x - 9 - long + 3, y, long };
  return { x: Math.min(WIDE - long - 2, Math.max(3, x - long / 2)), y: y < 24 ? y + 14 : y - 14, long };
}
function smallMap(p, fs, k, says) {
  const areas = fs.filter(pctOf).sort((a, b) => pctOf(a) - pctOf(b)), stripes = fs.filter(bigOf);
  const svg = sv('svg', { viewBox: `0 0 ${WIDE.toFixed(1)} ${TALL.toFixed(1)}`, role: 'img', 'aria-label': `${KINDS[k].name} map. ${says}` });
  const land = Object.entries(states).filter(([s]) => s !== 'AL');
  svg.append(sv('defs', {}, sv('pattern', { id: `st-${k}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('path', { d: 'M0,0V6', stroke: '#15181e', 'stroke-width': 1.3, 'stroke-opacity': .55 }))));
  for (const [, polys] of land) svg.append(sv('path', { d: path(polys), fill: '#f1f3f7' }));
  svg.append(sv('path', { d: path(states.AL), fill: '#fff' }));
  for (const f of areas) svg.append(sv('path', { d: path(polysOf(f.geometry)), fill: color(f.properties.fill, '#c5a392'), 'fill-opacity': .82, 'fill-rule': 'evenodd', stroke: color(f.properties.stroke, '#8b4726'), 'stroke-width': 1.2 }));
  for (const f of stripes) svg.append(sv('path', { d: path(polysOf(f.geometry)), fill: `url(#st-${k})`, 'fill-rule': 'evenodd' }));
  for (const [, polys] of land) svg.append(sv('path', { d: path(polys), fill: 'none', stroke: '#6b7890', 'stroke-width': .7 }));
  svg.append(sv('path', { d: path(states.AL), fill: 'none', stroke: '#15181e', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  for (const [s, c] of Object.entries(NEXT)) { const [x, y] = px(c); svg.append(sv('text', { x, y, class: 'st' }, s)); }
  const [x, y] = px(p.c), name = p.town ? p.name.replace(/ \(.*/, '') : 'You', at = nameSpot(x, y, name);
  for (const b of bandLabels(areas, { x0: Math.min(x - 6, at.x), x1: Math.max(x + 6, at.x + at.long), y: (y + at.y) / 2 })) svg.append(sv('text', { x: b.x, y: b.y + 4, class: 'pc' }, `${b.n}%`));
  svg.append(sv('circle', { cx: x, cy: y, r: 5.2, class: 'pin' }), sv('text', { x: at.x, y: at.y + 4.2, class: 'me' }, name));
  return svg;
}

/* ---------- the section ---------- */
/* An outlook day runs 12Z to 12Z (6 AM to 6 AM, 7 to 7 in summer). Around midnight the three maps don't all roll over together,
   so each tab looks for the map that really covers its day (j) and never assumes map 2 is tomorrow. */
function dayInfo(i) {
  const next = new Date(); next.setUTCHours(12, 0, 0, 0); if (next <= new Date()) next.setUTCDate(next.getUTCDate() + 1);
  const ends = [0, 1, 2].map(j => { const t = about(live.risk[j]); return t && Date.now() - live.riskAt[j] < FRESH ? +spcTime(t.EXPIRE) : 0; });
  const first = ends[0] > Date.now() ? ends[0] : +next, to = new Date(first + i * 24 * HOUR), j = ends.indexOf(+to), noon = new Date(to - 18 * HOUR);
  const t = j < 0 ? null : about(live.risk[j]);
  return { j, t, to, from: new Date(to - 24 * HOUR), name: !i && dayKey(noon) !== dayKey(new Date()) ? (noon < new Date() ? 'Tonight' : dayName(noon)) : dayName(noon), r: t && place && riskFor(place, live.risk[j]) };
}
function pickDay(i) { day = i; renderStorms(); drawRisk(); }
function renderStorms() {
  const days = [0, 1, 2].map(dayInfo), wait = live.riskTried ? 'Can\'t check' : 'Checking…';
  $('days').replaceChildren(...days.map((d, i) => {
    const b = el('button', { type: 'button' }, el('b', { textContent: d.name }), el('i', { textContent: d.r?.n || '\u2013' }), el('span', { textContent: !d.t ? wait : !d.r ? 'No storm area' : d.r.n ? d.r.name : 'Not severe' }));
    if (d.r?.n) b.setAttribute('aria-label', `${d.name}: ${d.r.name}, level ${d.r.n} of 5`);
    b.style.setProperty('--lv', d.r?.n ? COLORS[d.r.n] : '#e4e6e9');
    b.setAttribute('aria-pressed', i === day);
    b.onclick = () => { pickDay(i); $('days').children[i].focus(); };
    return b;
  }));
  const d = days[day], threats = d.t ? DAYS[d.j].map(k => ({ k, t: threatFor(place, d.j, k) })) : [], said = d.t ? summaryFor(d.j) : '';
  $('gist').textContent = !d.t ? (live.riskTried ? 'The storm outlook for this day can\'t be checked right now.' : 'Checking the storm outlook…')
    : !d.r ? `The outlook has no storm area over ${place.mid} for this day.` : d.r.n ? `${d.r.name} risk, level ${d.r.n} of 5.` : 'General thunderstorm area. Not in a severe risk area.';
  /* Both quotes are the Storm Prediction Center's own words. */
  const quotes = [d.r && [`What "${d.r.n ? d.r.name : 'general thunderstorm'}" means`, SAYS[d.r.n]], said && [`${d.name}'s forecast, for the whole country`, said]].filter(Boolean);
  $('said').hidden = !quotes.length;
  $('said').replaceChildren(...quotes.map(([t, q]) => el('p', {}, el('b', { textContent: t }), el('q', { textContent: q }))),
    ...(d.t ? [el('p', { className: 'fine' }, 'Word for word from the Storm Prediction Center. ', el('a', { href: WORDS(d.j + 1), textContent: 'Read the full outlook' }))] : []));
  $('later').hidden = !d.t || spcTime(d.t.VALID) <= new Date() || day > 0;
  $('later').textContent = $('later').hidden ? '' : `This outlook starts at ${clock(spcTime(d.t.VALID))}. Before then, go by the watches and warnings above.`;
  $('what').hidden = !d.t;
  $('threats').replaceChildren(...threats.map(({ k, t }) => {
    const K = KINDS[k], fs = t && areasOf(d.j, k), says = t ? sitsWhere(place, fs, t, k) : '';
    const num = el('strong', { className: t?.pct ? '' : 'words', textContent: !t ? (live.threatTried ? 'Can\'t check' : 'Checking…') : t.pct ? `${t.pct}%` : `Under ${K.min}%` });
    const text = el('div', {}, el('h4', { textContent: K.name }), num, says ? el('p', { textContent: says }) : '');
    const note = [K.what, t?.big ? `Intensity level ${t.big} of ${K.top}.` : ''].filter(Boolean).join(' ');
    if (note) text.append(el('p', { className: 'fine', textContent: note }));
    if (!t || !states) return el('li', { className: 'bare' }, text);
    const b = el('button', { type: 'button', className: 'small', title: 'Show this on the big map' }, smallMap(place, fs, k, says));
    b.onclick = () => showThreat(k);
    return el('li', {}, b, text);
  }));
  const striped = d.t && DAYS[d.j].some(k => areasOf(d.j, k)?.some(bigOf));
  $('means').textContent = `Each percentage is the Storm Prediction Center's chance of it happening within 25 miles of ${place.mid}. Flooding isn't included.${striped ? ' Stripes mark their intensity levels, which show "increasing intensity of significant severe hazards, should severe hazards occur."' : ''}`;
  $('from').textContent = d.t ? `Storm Prediction Center outlook for ${day || !$('later').hidden ? `${untilWord(d.from)} to ${untilWord(d.to)}` : `now until ${untilWord(d.to)}`}. Updated ${clock(spcTime(d.t.ISSUE))}${dayKey(spcTime(d.t.ISSUE)) === dayKey(new Date()) ? '' : ` ${fmt(spcTime(d.t.ISSUE), { weekday: 'long' })}`}, Central time.` : '';
}
const untilWord = x => `${fmt(x, { weekday: 'long' })} ${fmt(x, { hour: 'numeric' })}`;
