/* What About page: reads the useful parts out of official warnings, watches and advisories.
   The words come from the Weather Service. This file only sorts them, turns times into Central time, and measures from the town. */
'use strict';
const WATCH = n => `https://www.spc.noaa.gov/products/watch/ww${String(n).padStart(4, '0')}.html`;
const NEXT_DOOR = `https://api.weather.gov/alerts/active?area=MS,GA,TN,FL&event=${encodeURIComponent(RANK.join(','))}`;

/* ---------- words ---------- */
/* "At 1215 PM EST" and "1245 PM EST /1145 AM CST/" both become Central time: "11:15 AM", "11:45 AM". */
const ZONE = { E: -1, C: 0, M: 1, P: 2 };
function central(text) {
  const shift = (h, m, ap, z) => {
    let t = +h % 12 + (ap === 'PM' ? 12 : 0) + ZONE[z];
    /* Just after midnight Eastern is the day before here, which would make "Thursday" wrong, so leave it and name the zone. */
    if (t < 0 || t > 23) return `${h}:${m || '00'} ${ap} ${{ E: 'Eastern', M: 'Mountain', P: 'Pacific' }[z]}`;
    return `${t % 12 || 12}:${m || '00'} ${t < 12 ? 'AM' : 'PM'}`;
  };
  return text
    .replace(/\b\d{1,2}:?\d\d [AP]M [EMP][SD]T \/(\d{1,2}):?(\d\d) ([AP]M) C[SD]T\//g, (_, h, m, ap) => shift(h, m, ap, 'C'))
    .replace(/\b(\d{1,2}):?(\d\d) ([AP]M) C[SD]T \/\d{1,2}:?\d\d [AP]M [EMP][SD]T\//g, (_, h, m, ap) => shift(h, m, ap, 'C'))
    .replace(/\b(\d{1,2}):?(\d\d)? ([AP]M) ([ECMP])[SD]T\b/g, (_, h, m, ap, z) => shift(h, m, ap, z))
    .replace(/\b(midnight|noon) C[SD]T\b/gi, '$1').replace(/\bnoon E[SD]T\b/gi, '11:00 AM').replace(/\bmidnight E[SD]T\b/gi, 'midnight Eastern');
}
/* Joins broken lines into sentences, without the all-capitals shouting or the leftover dots. */
const tidy = s => central(s.replace(/\s+/g, ' ').replace(/life- threatening/gi, 'life-threatening').replace(/^[\s.*-]+/, '').trim()).replace(/\.\.\.+/g, ', ').replace(/ ,/g, ',');
const cap = s => s && s[0].toUpperCase() + s.slice(1);
/* One labeled part, such as HAZARD or IMPACTS, up to the blank line or next label that ends it. */
function part(text, label) {
  const m = new RegExp(`(?:^|\\n)\\s*\\*?\\s*${label}\\.\\.\\.\\s*([\\s\\S]*?)(?=\\n\\s*\\n|\\n\\s*\\* [A-Z]|$)`).exec(text);
  return m ? cap(tidy(m[1])) : '';
}
const param = (a, k) => a.properties.parameters?.[k]?.[0] || '';
const threatTag = a => ['tornadoDamageThreat', 'flashFloodDamageThreat', 'thunderstormDamageThreat'].map(k => param(a, k).toUpperCase()).find(Boolean) || '';
/* The Weather Service marks its strongest warnings. These are its own names for them. */
function strong(a) {
  const e = a.properties.event, t = threatTag(a);
  if (t === 'CATASTROPHIC') return e === 'Tornado Warning' ? 'Tornado Emergency' : 'Flash Flood Emergency';
  if (t === 'DESTRUCTIVE') return 'Destructive damage threat';
  if (t === 'CONSIDERABLE') return e === 'Tornado Warning' ? 'Particularly dangerous situation' : 'Considerable damage threat';
  return '';
}
/* ---------- where the storm is ---------- */
/* "2026-12-23T16:54:00-00:00...storm...227DEG...27KT...31.67,-83.21": when, where it came from, how fast, and one or more points. */
function motion(a) {
  const [when, , deg, kt, spots] = param(a, 'eventMotionDescription').split('...');
  const at = (spots || '').trim().split(/\s+/).map(s => s.split(',').map(Number).reverse()).filter(p => p.length === 2 && p.every(Number.isFinite)), t = new Date(when);
  if (!at.length || isNaN(t) || !/^\d+DEG$/.test(deg) || !/^\d+KT$/.test(kt)) return null;
  /* Their sentence says it best ("moving east at 45 mph"). The numbers are the backup. */
  const said = /moving (north|south|east|west|northeast|northwest|southeast|southwest) at (\d+)\s*mph/i.exec((a.properties.description || '').replace(/\s+/g, ' '));
  return { t, at, mph: said ? +said[2] : Math.round(parseInt(kt) * 1.1508 / 5) * 5, way: said ? said[1].toLowerCase() : COMPASS[Math.round((parseInt(deg) + 180) / 45) % 8] };
}
function stormSpot(p, a) {
  const m = motion(a);
  if (!m) return '';
  /* A line of storms has several points, so measure to the closest part of the line. */
  const c = m.at.length > 1 ? edgeFrom(p.c, { type: 'Polygon', coordinates: [m.at] }) : { d: miles(p.c, m.at[0]), way: heading(p.c, m.at[0]) };
  const where = c.d < 3 ? `very close to ${p.mid}` : `about ${mi(c.d)} ${c.way} of ${p.mid}`;
  return `At ${clock(m.t)} the ${m.at.length > 1 ? 'line of storms' : 'storm'} was ${where}, ${m.mph < 5 ? 'barely moving' : `moving ${m.way} at ${m.mph} mph`}.`;
}
/* The town names the warning lists. */
function named(text) {
  const m = /(?:locations impacted include|locations that will experience[^.]*?include|will be near|communities[^.]*?include)\s*\.\.\.\s*([\s\S]*?)(?=\n\s*\n|$)/i.exec(text);
  return m ? tidy(m[1]).replace(/\.$/, '') : '';
}

/* ---------- one alert, sorted ---------- */
function facts(p, a) {
  const { event, description, instruction } = a.properties, d = description || '', rows = [];
  const add = (k, v) => { if (v) rows.push([k, v]); };
  if (/HAZARD\.\.\./.test(d)) {
    const now = /(?:^|\n)\*?\s*(At \d[\s\S]*?)(?=\n\s*\n|$)/.exec(d), spot = stormSpot(p, a);
    const haz = part(d, 'HAZARD');
    if (haz !== 'Tornado.') add('What', haz); /* The headline already says that. */
    if (now) add('Right now', tidy(now[1]));
    add(`Measured from ${p.mid}`, spot);
    add('What it can do', part(d, 'IMPACT'));
    add('How they know', part(d, 'SOURCE'));
    if (event !== 'Tornado Warning') add('Tornado', cap(param(a, 'tornadoDetection').toLowerCase())); /* Their own tag, such as "Possible". */
    add('Places named in it', named(d));
  } else if (/WHAT\.\.\./.test(d)) {
    const river = /^Flood Warning$/.test(event) && part(d, 'WHERE');
    add('Where', river);
    add('What', part(d, 'WHAT'));
    add('When', part(d, 'WHEN'));
    add('What it can do', part(d, 'IMPACTS?'));
  }
  /* A few use their own labels, such as TIMING and WINDS in a Red Flag Warning. */
  if (!rows.length) for (const m of d.matchAll(/(?:^|\n)\* ([A-Z][A-Z ]{2,30})\.\.\.([\s\S]*?)(?=\n\s*\n|\n\s*\* [A-Z]|$)/g)) add(cap(m[1].toLowerCase()), cap(tidy(m[2])));
  /* A short note instead of labeled parts, such as "The storm has weakened. The warning will be allowed to expire." */
  if (!rows.length && !watchNo(a)) add('Latest', d.trim().split(/\n\s*\n/).slice(0, 2).map(tidy).join(' '));
  /* Their instructions come first. Leave out the notes about other alerts and web pages. */
  const told = (instruction || '').split(/\n\s*\n/).filter(x => x.trim() && !/remains? in effect|additional information|next statement|weather\.gov/i.test(x)).map(tidy).join(' ') || NWS_SAYS[event] || '';
  return { rows, told };
}
/* The Storm Prediction Center's fuller notice for a tornado or severe thunderstorm watch. */
const watchNo = a => / Watch$/.test(a.properties.event) && +(/\bWATCH\s+(?:NUMBER\s+)?(\d{1,4})\b/i.exec(a.properties.description || '')?.[1] || 0);
function readWatch(html, n) {
  const page = new DOMParser().parseFromString(html, 'text/html'), text = page.body?.textContent || '';
  if (!new RegExp(`Watch Number 0*${n}\\b`, 'i').test(text)) throw new Error('Not that watch');
  const threats = /Primary threats include\.\.\.\s*\n([\s\S]*?)(?=\n\s*\n|SUMMARY)/i.exec(text)?.[1] || '', out = [];
  /* Each threat starts at the same indent. A deeper indent carries on the line above. */
  const lines = threats.split('\n').filter(l => l.trim()), edge = Math.min(...lines.map(l => l.search(/\S/)));
  for (const l of lines) if (l.search(/\S/) > edge && out.length) out.push(`${out.pop()} ${l.trim()}`); else out.push(l.trim());
  return { threats: out, summary: tidy(/SUMMARY\.\.\.([\s\S]*?)(?=\n\s*\n)/.exec(text)?.[1] || '') };
}
live.watch = {};
const tried = {};
/* Fetched only for a watch that covers this town, once. After a failed try, wait most of a minute. Without that wait,
   each failure redraws the page, which asks again at once, and the page freezes. */
async function loadWatch(n) {
  if (live.watch[n]?.threats || live.watch[n] === 'loading' || Date.now() - (tried[n] || 0) < 50e3) return;
  tried[n] = Date.now(); live.watch[n] ||= 'loading';
  try {
    const r = await fetch(WATCH(n), { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${r.status} for watch ${n}`);
    live.watch[n] = readWatch(await r.text(), n);
  } catch (e) { console.warn('Watch details failed', n, e); live.watch[n] = 'failed'; }
  render();
}

/* ---------- warnings close by ---------- */
/* Next-door states too, since a storm can cross the state line. If this fails, the page just doesn't list them. */
const CLOSE = 30, CLOSE_FLOOD = 10; /* miles. Storms move toward you. Flooded ground doesn't. */
async function refreshNext() {
  try {
    const j = await getJSON(NEXT_DOOR);
    if (Array.isArray(j.features)) { live.next = j.features; live.nextAt = Date.now(); onAlerts(); }
  } catch (e) { console.warn('Next-door warnings failed', e); }
}
function everywhere() {
  /* With no town picked, the map is only about Alabama. */
  if (!place) return current().filter(a => codes(a).some(u => counties.byId[u]));
  /* The two lists load at different moments, so one can hold an older copy of the same drawn warning. Keep the newest. */
  const next = Date.now() - (live.nextAt || 0) < STALE ? current(live.next) : [], seen = new Set(), id = a => a.geometry ? keyOf(a) : a.properties.id;
  return [...current(), ...next].sort((a, b) => new Date(b.properties.sent) - new Date(a.properties.sent)).filter(a => !seen.has(id(a)) && seen.add(id(a)));
}
function closeBy(p, found) {
  const mine = new Set(found.map(x => keyOf(x.a))), out = [];
  for (const a of everywhere()) {
    if (!a.geometry || !RANK.includes(a.properties.event) || mine.has(keyOf(a)) || cover(p, a.geometry)) continue;
    const e = edgeFrom(p.c, a.geometry), co = p.co.filter(id => codes(a).includes(id));
    if (e && (e.d <= (/Flood/.test(a.properties.event) ? CLOSE_FLOOD : CLOSE) || co.length)) out.push({ a, ...e, co });
  }
  return out.sort((x, y) => RANK.indexOf(x.a.properties.event) - RANK.indexOf(y.a.properties.event) || x.d - y.d);
}

/* "Geneva County, and Holmes and Jackson counties in Florida", from the Weather Service's own list. */
const STATE = { MS: 'Mississippi', GA: 'Georgia', TN: 'Tennessee', FL: 'Florida' };
const covers = a => {
  const by = {};
  for (const x of (a.properties.areaDesc || '').split(';')) { const m = /^\s*(.+), ([A-Z]{2})\s*$/.exec(x); if (m) (by[m[2]] ??= []).push(m[1]); }
  const parts = Object.entries(by).sort(([x], [y]) => (y === 'AL') - (x === 'AL')).map(([s, c]) => `${list(c)} ${c.length > 1 ? 'counties' : 'County'}${STATE[s] ? ` in ${STATE[s]}` : ''}`);
  return parts.length && Object.values(by).flat().length <= 8 ? `It covers part of ${parts.join(', and ')}.` : '';
};

/* ---------- the cards ---------- */
/* Stays the same when an alert is updated, so a card the reader opened stays open. */
const keyOf = a => param(a, 'VTEC').split('.').slice(2, 6).join('.') || a.properties.id;
const opened = new Map();
function fold(key, title, open, ...kids) {
  const d = el('details', { open: opened.get(key) ?? open }, el('summary', {}, ...[title].flat()), ...kids);
  d.ontoggle = () => opened.set(key, d.open);
  return d;
}
/* The Weather Service breaks its lines for old screens, which looks ragged on a phone. Every word stays the same: only the breaks inside a sentence go. */
const unwrap = s => s.replace(/([^\n])\n(?![\s*-]|[A-Z ]+\.\.\.)/g, '$1 ');
function inside(p, a, how = '') {
  const { rows, told } = facts(p, a), n = watchNo(a), k = keyOf(a), out = [], w = n && live.watch[n], dl = el('dl');
  const row = (t, ...v) => dl.append(el('dt', { textContent: t }), el('dd', {}, ...v));
  if (told && how !== 'top') row(how === 'near' ? 'If you\'re in the warned area' : 'What to do', told);
  for (const [t, v] of rows) if (t !== 'Places named in it') row(t, v);
  if (w?.threats) {
    if (w.threats.length) row('What could happen', el('ul', {}, ...w.threats.map(t => el('li', { textContent: t }))));
    if (w.summary) row('What\'s going on', w.summary);
    dl.append(el('dd', { className: 'fine' }, 'Word for word from the Storm Prediction Center: ', el('a', { href: WATCH(n), textContent: `Watch ${n}` })));
  } else if (n) row('What could happen', w === 'failed' ? 'The details can\'t be loaded right now. ' : 'Getting the details…', w === 'failed' ? el('a', { href: WATCH(n), textContent: 'See them at the Storm Prediction Center' }) : '');
  if (dl.children.length) out.push(dl);
  const places = rows.find(r => r[0] === 'Places named in it')?.[1];
  if (places) out.push(fold(`${k} places`, 'Places named in it', false, el('p', { textContent: `${places}.` })));
  const { senderName, sent, description, instruction, headline } = a.properties;
  out.push(fold(`${k} text`, 'Full official text', false, el('p', { className: 'raw', textContent: unwrap([description, instruction].filter(Boolean).join('\n\n') || headline || '') })));
  const at = new Date(sent), foot = el('p', { className: 'fine', textContent: `From ${(senderName || 'the National Weather Service').replace(/^NWS (.+) [A-Z]{2}$/, 'the Weather Service in $1')}, ${clock(at)}${dayKey(at) === dayKey(new Date()) ? '' : ` ${fmt(at, { weekday: 'long' })}, ${dateOf(at)}`}.` });
  if (EVENTS[a.properties.event] && map) out.push(el('button', { type: 'button', textContent: 'Show it on the map', onclick: () => showWarning(a) }));
  out.push(foot);
  return out;
}
/* One line that says the most: the hazard, or the first threat in a watch. */
function gistOf(p, a) {
  const w = live.watch[watchNo(a)];
  return w?.threats?.[0] ? `${w.threats[0]}.` : facts(p, a).rows.find(r => r[0] === 'What' || r[0] === 'Latest')?.[1] || '';
}
