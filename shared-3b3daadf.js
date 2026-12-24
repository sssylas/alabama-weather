/* SETTINGS
   Web addresses, colors, lists and official wording that more than one page needs. Nothing here does anything by itself.
   The words in NWS_SAYS and PATHS are quotes. Copy them exactly from the official page or leave them alone. */

'use strict';

/* ---------- Where the weather comes from ---------- */

/* Every warning, watch and advisory for Alabama right now. */
const ALERTS = 'https://api.weather.gov/alerts/active?area=AL';

/* The storm risk map for day 1, 2 or 3. RISK(1) is today. */
const RISK = d => `https://www.spc.noaa.gov/products/outlook/day${d}otlk_cat.lyr.geojson`;

/* ---------- How often to check ---------- */

/* How often to check again. Time in JavaScript is counted in thousandths of a second, so 60e3 is one minute. */
const REFRESH = 60e3;

/* After 3 minutes with no answer, stop trusting the old warnings and say they can't be checked. */
const STALE = 3 * 60e3;

/* ---------- Names, colors and order ---------- */

/* The corners of Alabama: [west, south] and [east, north]. */
const BOUNDS = [
  [-88.6, 30.1],
  [-84.8, 35.1]
];

/* What the Storm Prediction Center calls each risk level: its number and its name. */
const LEVELS = {
  MRGL: [1, 'Marginal'],
  SLGT: [2, 'Slight'],
  ENH: [3, 'Enhanced'],
  MDT: [4, 'Moderate'],
  HIGH: [5, 'High']
};

/* One color for each risk level. The first is empty because there is no level 0. */
const COLORS = ['', '#66a366', '#f0cf45', '#f59a52', '#dc5a5a', '#d765d7'];

/* The most urgent warnings, worst first. */
const RANK = [
  'Tornado Warning',
  'Extreme Wind Warning',
  'Flash Flood Warning',
  'Severe Thunderstorm Warning'
];

/* ---------- The official words ---------- */

/* Word for word from weather.gov/safety, for alerts that arrive without their own instructions (tornado and thunderstorm watches always do).
   Don't reword these or add your own. */
const NWS_SAYS = {
  'Tornado Warning':
    'Move to an interior room on the lowest floor of a sturdy building. Avoid windows. If in a mobile home, a vehicle, or outdoors, move to the closest substantial shelter and protect yourself from flying debris.',
  'Severe Thunderstorm Warning':
    'Take shelter in a substantial building. Get out of mobile homes that can blow over in high winds.',
  'Flash Flood Warning': 'If you are in a flood prone area move immediately to high ground.',
  'Flood Warning': 'It is NEVER safe to drive or walk into flood waters.',
  'Tornado Watch':
    'Tornadoes are possible in and near the watch area. Review and discuss your emergency plans, take inventory of your supplies and check your safe room. Be ready to act quickly if a warning is issued or you suspect a tornado is approaching.',
  'Severe Thunderstorm Watch':
    'Severe thunderstorms are possible in and near the watch area. Stay informed and be ready to act if a severe thunderstorm warning is issued.',
  'Flood Watch':
    'A Flood Watch is issued when conditions are favorable for flooding. It does not mean flooding will occur, but it is possible.'
};

/* From the Storm Prediction Center's tornado questions page, word for word. */
const PATHS = {
  url: 'https://www.spc.noaa.gov/faq/tornado/',
  said: 'Tornadoes can appear from any direction. Most move from southwest to northeast, or west to east.'
};

/* ---------- Places the maps need ---------- */

/* The Weather Service radars that reach Alabama. */
const SITES = [
  ['BMX', 'Birmingham', -86.76972, 33.17194],
  ['MXX', 'Maxwell AFB', -85.78975, 32.53664],
  ['HTX', 'Northeast Alabama', -86.08361, 34.93055],
  ['MOB', 'Mobile', -88.23972, 30.67944],
  ['EOX', 'Fort Rucker', -85.45938, 31.46055],
  ['GWX', 'Columbus AFB', -88.32919, 33.89691],
  ['EVX', 'Eglin AFB', -85.92166, 30.56503]
].map(([id, name, x, y]) => ({ id, name, c: [x, y] }));

/* Big cities to print on maps: name, longitude, latitude. */
const CITIES = [
  ['Birmingham', -86.81, 33.519],
  ['Huntsville', -86.586, 34.73],
  ['Montgomery', -86.308, 32.379],
  ['Mobile', -88.04, 30.695],
  ['Tuscaloosa', -87.569, 33.21],
  ['Dothan', -85.39, 31.223],
  ['Auburn', -85.481, 32.61]
];

/* HELPERS
   Small tools every other file uses. Learn $ and el first, because they are everywhere. */

'use strict';

/* ---------- Working with the page ---------- */

/* Finds something on the page by its id. $('headline') is the element with id="headline". */
const $ = id => document.getElementById(id);

/* Makes a new piece of the page. el('p', { textContent: 'Hi' }) makes <p>Hi</p>. Anything after that goes inside it. */
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

/* ---------- Saving on this device ---------- */

/* The chosen town follows you between pages. Only the town is kept, on this device. GPS spots are never kept. */
const store = {
  get: k => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  }
};

/* ---------- Writing things out ---------- */

/* Rounds a distance the way people say it: 3 stays 3, and 38 becomes 40. */
const near = n => (n < 10 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5);

/* "1 mile", "3 miles", "40 miles". */
const milesText = n => `${near(n)} mile${near(n) === 1 ? '' : 's'}`;

/* Joins words like a sentence: "Dale", "Dale and Coffee", "Dale, Coffee, and Geneva". */
const list = a =>
  a.length < 2
    ? a.join('')
    : a.slice(0, -1).join(', ') + (a.length > 2 ? ',' : '') + ' and ' + a.at(-1);

/* GEOMETRY
   Map math: is a town inside a warning, how far away is it, and in which direction?
   Every point is [longitude, latitude], so east-west comes first. A ring is a list of points that goes around a shape.
   A polygon is a list of rings: the outside edge first, then any holes. */

'use strict';

/* ---------- Is it inside? ---------- */

/* Weather files store shapes in a few different ways. This turns any of them into a plain list of polygons. */
const polysOf = g =>
  !g
    ? []
    : g.type === 'Polygon'
    ? [g.coordinates]
    : g.type === 'MultiPolygon'
    ? g.coordinates
    : g.type === 'GeometryCollection'
    ? g.geometries.flatMap(polysOf)
    : [];

/* Is a point inside a ring? Imagine a line going straight out from the point. If it crosses the edge an odd number of times, the point is inside. */
function inRing([x, y], r) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[j];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
      hit = !hit;
    }
  }
  return hit;
}

/* Is a point inside any of these polygons? A point in a hole is not inside. */
const inPolys = (p, polys) => polys.some(q => q.reduce((h, r) => (inRing(p, r) ? !h : h), false));

/* ---------- Do two shapes touch? ---------- */

/* Which side of the line from a to b is c on? 1 is one side, -1 is the other, and 0 is right on it. */
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/* Do the edges of two shapes cross anywhere? Two lines cross when each one has its ends on opposite sides of the other. */
function edgesCross(A, B) {
  for (const p of A) {
    for (const r of p) {
      for (let i = 1; i < r.length; i++) {
        const a = r[i - 1];
        const b = r[i];
        for (const q of B) {
          for (const s of q) {
            for (let k = 1; k < s.length; k++) {
              const c = s[k - 1];
              const d = s[k];
              if (
                Math.max(a[0], b[0]) < Math.min(c[0], d[0]) ||
                Math.max(c[0], d[0]) < Math.min(a[0], b[0])
              )
                continue;
              if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/* How much of a place a shape covers: 0 none, 1 part, 2 all. */
function cover(place, geom) {
  const B = polysOf(geom);
  if (!place.shape) return inPolys(place.c, B) ? 2 : 0;
  if (edgesCross(place.shape, B)) return 1;
  const held = place.shape.filter(p => inPolys(p[0][0], B)).length;
  if (held === place.shape.length) return 2;
  return held || B.some(p => inPolys(p[0][0], place.shape)) ? 1 : 0;
}

/* ---------- How far, and which way ---------- */

/* Multiply degrees by this to get radians, which Math.sin and Math.cos need. */
const rad = Math.PI / 180;

/* Miles between two points, allowing for the curve of the earth. */
function miles(a, b) {
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}

/* The eight directions, clockwise from north. */
const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest'
];

/* Which direction b is from a: "north", "southwest" and so on. */
const heading = (a, b) =>
  COMPASS[
    Math.round(Math.atan2((b[0] - a[0]) * Math.cos(a[1] * rad), b[1] - a[1]) / rad / 45 + 8) % 8
  ];

/* Nearest point on an area's edge, in miles. */
function edgeFrom(c, geom) {
  const k = Math.cos(c[1] * rad);
  const best = { d: Infinity };
  for (const poly of polysOf(geom)) {
    for (const r of poly) {
      for (let i = 1; i < r.length; i++) {
        const ax = (r[i - 1][0] - c[0]) * k;
        const ay = r[i - 1][1] - c[1];
        const dx = (r[i][0] - c[0]) * k - ax;
        const dy = r[i][1] - c[1] - ay;
        const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
        const x = ax + t * dx;
        const y = ay + t * dy;
        const d = Math.hypot(x, y);
        if (d < best.d) {
          best.d = d;
          best.at = [c[0] + x / k, c[1] + y];
        }
      }
    }
  }
  return best.at ? { d: miles(c, best.at), way: heading(c, best.at) } : null;
}

/* TIME
   Turns computer time into words. Everything is shown in Central time, wherever the reader's phone thinks it is. */

'use strict';

/* The base for everything below. It writes a date with whichever parts you ask for. */
const formatDate = (d, o) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', ...o }).format(d);

/* "4:35 PM" */
const clock = d => formatDate(d, { hour: 'numeric', minute: '2-digit' });

/* "12/24/2026". Handy for checking whether two times are on the same day. */
const dayKey = d => formatDate(d, { year: 'numeric', month: '2-digit', day: '2-digit' });

/* Every day comes with its date, so nobody has to work out which Thursday it is. */
const dateOf = (d, month = 'long') => formatDate(d, { month, day: 'numeric' });

/* When a warning ends: "4:35 PM", or "midnight tonight". It adds the day when that isn't today. */
const until = d => {
  if (clock(d) === '12:00 AM') {
    const n = new Date(d - 6e4);
    return `midnight ${
      dayKey(n) === dayKey(new Date())
        ? 'tonight'
        : `${formatDate(n, { weekday: 'long' })} night, ${dateOf(n, 'short')}`
    }`;
  }
  const c = clock(d) === '12:00 PM' ? 'noon' : clock(d);
  return dayKey(d) === dayKey(new Date())
    ? c
    : `${formatDate(d, { weekday: 'long' })}, ${dateOf(d, 'short')} at ${c}`;
};

/* The Storm Prediction Center writes times like 202612241200, in UTC. This turns one into a real date. */
const timeFromSpc = s =>
  new Date(
    Date.UTC(+s.slice(0, 4), s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12))
  );

/* "Today", "Tomorrow" or "Saturday". */
function dayName(d) {
  if (dayKey(d) === dayKey(new Date())) return 'Today';
  return dayKey(d) === dayKey(new Date(Date.now() + 864e5))
    ? 'Tomorrow'
    : formatDate(d, { weekday: 'long' });
}

/* LIVE DATA
   Gets warnings and storm risk from the Weather Service, and works out which ones matter for a town.
   When new data arrives, this file calls onAlerts() or onRisk(). Each page has its own version of those two.
   Uses: settings.js (ALERTS, RISK, REFRESH, STALE, RANK), helpers.js ($, list), geometry.js (polysOf, cover),
     places.js (place, countyName), each page's own onAlerts and onRisk. */

'use strict';

/* ---------- What we know right now ---------- */

/* Everything we've downloaded so far, and when. null means we haven't got it yet, which is not the same as "nothing is happening". */
const live = { alerts: null, alertsAt: 0, risk: [null, null, null], riskAt: [0, 0, 0] };

/* Downloads a file of data. It gives up after 15 seconds and never uses an old saved copy. */
async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${r.status} from ${url}`);
  return r.json();
}

/* ---------- Getting it ---------- */

/* Gets the newest warnings. If that fails, the old ones stay and STALE decides how long to trust them. */
async function refreshAlerts() {
  try {
    const d = await getJSON(ALERTS);
    if (!Array.isArray(d.features)) throw new Error('No alert list');
    live.alerts = d.features;
    live.alertsAt = Date.now();
  } catch (e) {
    console.warn('Alerts failed', e);
  }
  live.tried = true;
  onAlerts();
}

/* Checks now, then every minute, and again whenever someone comes back to the tab. */
function keepAlertsFresh() {
  refreshAlerts();
  setInterval(refreshAlerts, REFRESH);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshAlerts();
    }
  });
}

/* A real outlook map: dated, and every storm area in it has a shape. An empty shape is only normal for "none today". */
const goodMap = fs =>
  Array.isArray(fs) &&
  fs.some(f => f.properties?.VALID) &&
  fs.every(
    f =>
      !/^(0\.\d+|CIG\d|TSTM|MRGL|SLGT|ENH|MDT|HIGH)$/.test(f.properties?.LABEL) ||
      polysOf(f.geometry).length
  );

/* Gets the storm risk for days 1, 2 and 3. If one fails, the others still show. */
async function refreshRisk() {
  await Promise.all(
    [1, 2, 3].map(async (d, i) => {
      try {
        const j = await getJSON(RISK(d));
        if (!goodMap(j.features)) throw new Error('No outlook');
        live.risk[i] = j.features;
        live.riskAt[i] = Date.now();
      } catch (e) {
        console.warn('Outlook failed', d, e);
      }
    })
  );
  live.riskTried = true;
  onRisk();
}

/* ---------- Reading the warnings ---------- */

/* When a warning ends. */
const endOf = a => new Date(a.properties.ends || a.properties.expires);

/* Only real warnings that haven't ended or been canceled. */
const current = (list = live.alerts) =>
  (list || []).filter(
    a =>
      a.properties.status === 'Actual' &&
      a.properties.messageType !== 'Cancel' &&
      endOf(a) > new Date()
  );

/* The official codes for the counties or zones a warning covers. */
const codes = a => a.properties.geocode?.UGC || [];

/* Alerts that touch a place. With a drawn outline, the outline decides; otherwise the county or zone list does. */
function alertsFor(p) {
  const out = [];
  for (const a of current()) {
    if (a.geometry) {
      const c = cover(p, a.geometry);
      if (c) {
        out.push({ a, part: c === 1 ? p.name : null });
      }
      continue;
    }
    const byCounty = p.co.filter(id => codes(a).includes(id));
    const byZone = p.z.filter(z => codes(a).includes(z));
    if (!byCounty.length && !byZone.length) continue;
    const all = byCounty.length === p.co.length || byZone.length === p.z.length;
    out.push({
      a,
      part: all
        ? null
        : byCounty.length
        ? `${p.name} in ${list(byCounty.map(countyName))} County`
        : p.name
    });
  }
  const rank = e => {
    const i = RANK.indexOf(e);
    return i >= 0 ? i : / Warning$/.test(e) ? 10 : / Watch$/.test(e) ? 20 : 30;
  };
  /* Of two of the same kind, the one the Weather Service marked stronger comes first, then the newest. */
  const mark = a =>
    Math.min(
      ...['tornadoDamageThreat', 'flashFloodDamageThreat', 'thunderstormDamageThreat']
        .map(k =>
          ['CATASTROPHIC', 'DESTRUCTIVE', 'CONSIDERABLE'].indexOf(
            a.properties.parameters?.[k]?.[0]?.toUpperCase()
          )
        )
        .map(i => (i < 0 ? 9 : i))
    );
  out.sort(
    (x, y) =>
      rank(x.a.properties.event) - rank(y.a.properties.event) ||
      mark(x.a) - mark(y.a) ||
      new Date(y.a.properties.sent) - new Date(x.a.properties.sent)
  );
  /* Several offices issue the same countywide watch, so those are listed once. Drawn warnings are separate storms or rivers. */
  const seen = new Set();
  return out.filter(x => {
    const k = x.a.geometry ? x.a.properties.id : x.a.properties.event;
    return seen.has(k) ? false : seen.add(k);
  });
}

/* ---------- Warnings for the chosen town ---------- */

/* Is the chosen town in one of the four most urgent warnings right now? */
const urgent = () => !!place && alertsFor(place).some(x => RANK.includes(x.a.properties.event));

/* A red strip on the learning pages when the chosen town has an urgent warning. */
function strip() {
  const box = $('strip');
  if (!box) return false;
  const hit =
    place && Date.now() - live.alertsAt < STALE
      ? alertsFor(place).find(x => RANK.includes(x.a.properties.event))
      : null;
  box.hidden = !hit;
  if (hit) {
    $('strip-text').textContent = `${hit.a.properties.event} for ${hit.part ? 'part of ' : ''}${
      place.mid
    }.`;
  }
  return !!hit;
}

/* PLACES
   The lists of Alabama's towns and counties, and which town was picked.
   In data/towns.json each town is short: n is its name, s its name in web addresses, c its spot on the map and co its counties.
   Uses: helpers.js (store, list), geometry.js (inPolys), live-data.js (getJSON, codes), search.js (plain,
     shortName). */

'use strict';

/* ---------- The lists ---------- */

/* Every town, from data/towns.json. */
let towns = [];

/* Every county and its outline, from data/counties.json. */
let counties = null;

/* The town being shown right now, or null. */
let place = null;

/* Downloads both lists. Gives back false if they won't load. */
async function loadPlaces() {
  try {
    const [c, t] = await Promise.all([getJSON('data/counties.json'), getJSON('data/towns.json')]);
    c.byId = Object.fromEntries(c.features.map(f => [f.properties.id, f]));
    counties = c;
    towns = t.map(x => ({ ...x, k: plain(x.n), whole: plain(shortName(x.n)).replace(/ /g, '') }));
    return true;
  } catch (e) {
    console.warn('Town list failed', e);
    return false;
  }
}

/* Turns a town from the list into a "place", which is what the rest of the code works with. */
const asPlace = t => ({
  town: true,
  name: t.n,
  mid: t.n,
  s: t.s,
  c: t.c,
  co: t.co,
  z: t.z || t.co.flatMap(id => counties.byId[id].properties.z)
});

/* Downloads the town's real city limits and landmarks. Without them, only the middle of town can be checked. */
async function outline(p) {
  try {
    const d = await getJSON(`data/towns/${p.s}.json`);
    if (!Array.isArray(d.g)) throw new Error('Bad outline');
    p.shape = d.g;
    p.tips = d;
    return true;
  } catch {
    return false;
  }
}

/* ---------- Counties ---------- */

/* A county's name from its code: ALC015 is Calhoun. */
const countyName = id => counties.byId[id].properties.name;

/* "Calhoun County", or "Calhoun and Talladega counties". */
const countyWord = (names, end = '') =>
  `${list(names)} ${names.length > 1 ? 'counties' : 'County'}${end}`;

/* Which county a point is in. Gives back nothing when it's outside Alabama. */
const countyAt = p => counties.features.find(f => inPolys(p, f.geometry.coordinates));

/* Any list of warnings says where they are: "in Houston County", "in Coffee, Dale, Geneva and 2 more counties".
   Without that, a warning far away reads like one for the town on the page. */
function whereIn(alerts) {
  const n = [...new Set(alerts.flatMap(codes))]
    .map(u => counties?.byId[u]?.properties.name)
    .filter(Boolean)
    .sort();
  return !n.length
    ? 'outside Alabama'
    : `in ${
        n.length > 4
          ? `${n.slice(0, 3).join(', ')} and ${n.length - 3} more counties`
          : `${list(n)} ${n.length > 1 ? 'counties' : 'County'}`
      }`;
}

/* ---------- Remembering the town ---------- */

/* Saves the town, and adds it to the links in the bar so the next page opens with it too. */
function remember(slug) {
  if (slug) {
    store.set('town', slug);
  }
  document.querySelectorAll('.site a, a.keep').forEach(a => {
    const u = new URL(a.href);
    if (slug) {
      u.searchParams.set('town', slug);
    } else {
      u.searchParams.delete('town');
    }
    a.href = u.href;
  });
}

/* Which town to open with: the one in the web address first, or else the last one picked on this device. */
function startTown() {
  const asked = new URLSearchParams(location.search).get('town');
  if (new URLSearchParams(location.search).has('alabama'))
    return { asked: null, town: null }; /* "See all of Alabama" */
  const find = s => s && towns.find(x => x.s === s.toLowerCase());
  return { asked, town: find(asked) || (asked ? null : find(store.get('town'))) };
}

/* SEARCH
   The "What about ___?" box at the top of every page.
   Follow it in this order: setupSearch listens for typing, showHits fills the list, take picks one, and pickTown opens it.
   Uses: settings.js (CITIES), helpers.js ($, el), geometry.js (miles, heading), places.js (towns, counties,
     loadPlaces, countyName, remember, startTown), each page's own chooseTown. */

'use strict';

/* ---------- Finding a town ---------- */

/* The towns in the list under the box right now. */
let matches = [];

/* Which one is highlighted. -1 means none. */
let at = -1;

/* Makes spelling simpler before comparing: small letters, no marks, "Ft." becomes "fort" and "Mt." becomes "mount". */
const plain = s =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\bft\b/g, 'fort')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\bmt\b/g, 'mount')
    .replace(/\s+/g, ' ')
    .trim();

/* "What about Anniston, AL" is just "anniston". Only used when the words as typed match nothing. */
const justTown = s => s.replace(/^what about /, '').replace(/ a[labm]*$/, '');

/* Up to six towns for what was typed. Names that start with it come first, then shorter names. */
const findTowns = s =>
  s
    ? towns
        .map(t => ({ t, k: t.k.startsWith(s) ? 0 : t.k.includes(' ' + s) ? 1 : 9 }))
        .filter(x => x.k < 9)
        .sort((a, b) => a.k - b.k || a.t.n.length - b.t.n.length)
        .slice(0, 6)
        .map(x => x.t)
    : [];

/* The Geography page asks which county a town is in, so its list leaves the county out.
   The two Mount Olives have the county in their names. There, directions tell them apart. */
const shortName = n => n.replace(/ \(.+ County\)$/, '');

/* The small gray words next to a town in the list: its county or, on the Geography page, the closest city. */
function besideTown(t) {
  if (!document.body.classList.contains('geo')) return `${countyName(t.co[0])} County`;
  if (shortName(t.n) === t.n) return '';
  const c = CITIES.map(x => ({ n: x[0], p: [x[1], x[2]], d: miles([x[1], x[2]], t.c) })).sort(
    (a, b) => a.d - b.d
  )[0];
  return `${heading(c.p, t.c)} of ${c.n}`;
}

/* ---------- When it is spelled wrong ---------- */

/* How many letters are wrong, missing, extra or swapped between two words. */
function typos(a, b) {
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

/* The towns spelled most like what was typed. Spaces don't count, so "phenixcity" works. */
function closest(s) {
  const q = justTown(s).replace(/ /g, '');
  const most = q.length < 4 ? 0 : q.length < 6 ? 1 : 2;
  const near = towns
    .map(t => ({ t, d: typos(q, t.whole) }))
    .filter(x => x.d <= most)
    .sort((a, b) => a.d - b.d);
  return near
    .filter(x => x.d === near[0].d)
    .slice(0, 3)
    .map(x => x.t);
}

/* A guess is never opened by itself, since the wrong town would show the wrong warnings. The reader picks it. */
function offer() {
  const s = plain($('q').value);
  const found = matches.length || countyNamed(s) ? [] : closest(s);
  const geo = document.body.classList.contains('geo');
  if (found.length) {
    $('hint').replaceChildren(
      'Did you mean ',
      el(
        'span',
        { className: 'row' },
        ...found.map(t =>
          el('button', {
            type: 'button',
            textContent: geo ? [shortName(t.n), besideTown(t)].filter(Boolean).join(', ') : t.n,
            onclick: () => pickTown(t)
          })
        )
      )
    );
  }
  return found.length > 0;
}

/* Did they type a county, like "Calhoun County"? If so, gives back its name. */
const countyNamed = s => {
  const m = /^(.+) (county|co)$/.exec(justTown(s));
  return (
    m &&
    counties?.features
      .map(f => f.properties.name)
      .find(n => plain(n).replace(/ /g, '') === m[1].replace(/ /g, ''))
  );
};

/* What to say when nothing matches: a county, a ZIP code or an unknown name. */
function notFound() {
  if (!towns.length) return "The town list didn't load. Check your connection and reload the page.";
  const s = plain($('q').value);
  const c = countyNamed(s);
  const tap = $('gps') ? ', or tap your spot on the map' : '';
  return c
    ? `This site goes by town. Type a town in ${c} County${tap}.`
    : /^\d[\d ]*$/.test(justTown(s))
    ? `ZIP codes don't work here. Type your town's name${tap}.`
    : `No Alabama town by that name. Check the spelling${tap}.`;
}

/* ---------- The list under the box ---------- */

/* Fills the list under the box. */
function showHits() {
  const s = plain($('q').value);
  const box = $('hits');
  matches = countyNamed(s) ? [] : findTowns(s);
  if (!matches.length && !countyNamed(s)) {
    matches = findTowns(justTown(s));
  }
  at = matches.length ? 0 : -1;
  box.replaceChildren(
    ...matches.map((t, i) => {
      const li = el(
        'li',
        { id: 'hit' + i },
        document.body.classList.contains('geo') ? shortName(t.n) : t.n,
        el('span', { textContent: besideTown(t) })
      );
      li.setAttribute('role', 'option');
      li.onpointerdown = e => {
        e.preventDefault();
        take(i);
      };
      return li;
    })
  );
  mark();
}

/* Shows or hides the list, and highlights one town. The aria words tell screen readers the same thing. */
function mark() {
  const open = matches.length > 0;
  $('hits').hidden = !open;
  $('q').setAttribute('aria-expanded', open);
  [...$('hits').children].forEach((li, i) => li.setAttribute('aria-selected', i === at));
  if (at >= 0) {
    $('q').setAttribute('aria-activedescendant', 'hit' + at);
  } else {
    $('q').removeAttribute('aria-activedescendant');
  }
}

/* Empties and hides the list. */
function closeHits() {
  matches = [];
  at = -1;
  mark();
}

/* Someone picked number i in the list. */
function take(i) {
  const t = matches[i];
  closeHits();
  $('q').blur();
  pickTown(t);
}

/* ---------- Picking a town ---------- */

/* What picking a town in the bar does. A page without its own answer sends people to one. */
let onPick = null;

/* Every way of picking a town ends up here. */
function pickTown(t) {
  $('hint').textContent = '';
  return onPick ? onPick(t) : chooseTown(t);
}

/* ---------- The town inside the box ---------- */

/* The town goes right in the question, so its letters shrink until the whole name fits in the box. */
const ruler = document.createElement('canvas').getContext('2d');

/* Shrinks the letters in the box when a name is too long for it. */
function fitName() {
  const q = $('q');
  q.style.fontSize = '';
  const css = getComputedStyle(q);
  const size = parseFloat(css.fontSize);
  const room = q.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  ruler.font = `${css.fontWeight} ${size}px ${css.fontFamily}`;
  const long = ruler.measureText(q.value || q.placeholder).width * 1.04;
  if (long > room && room > 0) {
    q.style.fontSize = `${Math.max(14, Math.floor((size * room) / long))}px`;
  }
}

/* Puts a town's name in the box. */
function nameIn(name) {
  $('q').value = name;
  fitName();
}

/* ---------- Turning it on ---------- */

/* Turns the box on: typing, arrow keys, Enter and Escape. Every page calls this once. */
function setupSearch() {
  $('q').oninput = () => {
    $('hint').textContent = '';
    fitName();
    showHits();
    offer();
  };
  addEventListener('resize', fitName);
  document.fonts?.ready.then(fitName);
  $('q').onfocus = () => $('q').select();
  $('q').onblur = closeHits;
  $('q').onkeydown = e => {
    if (e.key === 'Escape') {
      closeHits();
      $('hint').textContent = '';
    }
    if (!matches.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    at = (at + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
    mark();
  };
  $('search').onsubmit = e => {
    e.preventDefault();
    if (!matches.length) {
      showHits();
    }
    if (matches.length) {
      take(at);
    } else if (offer()) {
      $('hint').querySelector('button').focus();
    } else if ($('q').value.trim()) {
      $('hint').textContent = notFound();
    } else {
      $('q').focus();
    }
  };
}

/* Pages with no answer of their own: the bar opens the town's answer. Gives back the town this person picked last. */
async function justAsk() {
  setupSearch();
  onPick = t => {
    location.href = `index.html?town=${t.s}`;
  };
  if (!(await loadPlaces())) return null;
  const { town } = startTown();
  if (town) {
    remember(town.s);
    nameIn(town.n);
  }
  return town;
}

/* LITTLE MAP
   Draws a small Alabama with one or more counties filled in.
   Uses: geometry.js (polysOf, rad), places.js (counties). */

'use strict';

/* Drawings inside a page (SVG) have to be made with this address, or the browser won't draw them. */
const SV = 'http://www.w3.org/2000/svg';

/* Draws the state in a w by h space. co is the counties to fill in, and c is the spot for the dot. */
function stateArt(svg, w, h, co = [], c = null, dot = 5) {
  const k = Math.cos(32.7 * rad);
  const W = -88.5;
  const N = 35.03;
  const wide = (-84.87 + 88.5) * k;
  const tall = 35.03 - 30.12;
  const z = Math.min((w - 4) / wide, (h - 4) / tall);
  const at = ([x, y]) =>
    [(x - W) * k * z + (w - wide * z) / 2, (N - y) * z + (h - tall * z) / 2].map(
      n => Math.round(n * 10) / 10
    );
  const line = f =>
    polysOf(f.geometry)
      .map(p => {
        let last = '';
        return (
          'M' +
          p[0]
            .map(at)
            .map(q => q.join())
            .filter(q => q !== last && (last = q))
            .join('L') +
          'Z'
        );
      })
      .join('');
  const add = (tag, o) => {
    const n = document.createElementNS(SV, tag);
    for (const [a, v] of Object.entries(o)) {
      n.setAttribute(a, v);
    }
    svg.append(n);
  };
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  /* A thick outline with the land painted over it leaves a clean edge around the whole state. */
  const all = counties.features.map(line).join('');
  for (const cls of ['edge', 'land']) {
    add('path', { class: cls, d: all });
  }
  if (co.length) {
    add('path', { class: 'on', d: co.map(id => line(counties.byId[id])).join('') });
  }
  if (c) {
    const [cx, cy] = at(c);
    add('circle', { cx, cy, r: dot });
  }
}

/* MAP
   Starts the zoomable map and keeps its colors in step with light and dark.
   The map itself is MapLibre, a free library. The streets come from OpenFreeMap.
   Uses: settings.js (BOUNDS), helpers.js ($), geometry.js (cover), light-dark.js (tone). */

'use strict';

/* The MapLibre map, once it has started. */
let map = null;

/* True when the map can be drawn on. Before that, adding anything to it fails. */
let ready = false;

/* The marker on the chosen town. */
let pin = null;

/* A map layer with nothing on it. */
const empty = { type: 'FeatureCollection', features: [] };

/* Did they turn off animations on their device? If so, the map jumps instead of gliding. */
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Colors ---------- */

/* Our map layers name their colors ("--m-line") instead of holding them, so the whole map can change with light and dark. */
const worn = [];

/* Gives a layer its colors, and writes down which ones to change when light or dark is picked. */
function wear(layer) {
  layer.paint = Object.fromEntries(
    Object.entries(layer.paint || {}).map(([k, v]) => {
      if (typeof v !== 'string' || !v.startsWith('--')) return [k, v];
      worn.push([layer.id, k, v]);
      return [k, tone(v)];
    })
  );
  return layer;
}

/* Repaints every layer after a switch between light and dark. */
function paintMap() {
  if (ready) {
    for (const [id, k, v] of worn) {
      if (map.getLayer(id)) {
        map.setPaintProperty(id, k, tone(v));
      }
    }
  }
}

/* The street map comes in one set of colors, so its own layers get ours too. */
const STREETS = [
  [/^background$|^road_(area_)?pier/, '--m-land'],
  [/^water(way)?$/, '--m-water'],
  [/^(building|landuse_residential|aeroway)/, '--m-built'],
  [/^(landcover_wood|park)/, '--m-green'],
  [/^railway.*dashline/, '--m-land'],
  [/^railway/, '--m-road-edge'],
  [/motorway_(casing|subtle)|major_(casing|subtle)|highway_(minor|path)/, '--m-road-edge'],
  [/_inner$/, '--m-road'],
  [/^boundary/, '--m-line']
];

/* Puts our colors on the street map. */
function wearStreets() {
  for (const l of map.getStyle().layers) {
    const c = STREETS.find(([re]) => re.test(l.id))?.[1];
    if (l.type === 'symbol') {
      worn.push([l.id, 'text-color', '--m-ink'], [l.id, 'text-halo-color', '--m-halo']);
      map.setPaintProperty(l.id, 'text-halo-width', 1.5);
    } else if (c && ['fill', 'line', 'background'].includes(l.type)) {
      worn.push([l.id, `${l.type}-color`, c]);
    }
  }
}

/* ---------- Starting and moving the map ---------- */

/* On a page that scrolls, the map waits for two fingers or Ctrl, so it never catches someone scrolling past it. */
function startMap(onClick, onReady, scrolls) {
  map = new maplibregl.Map({
    container: 'map',
    style: 'https://tiles.openfreemap.org/styles/fiord',
    bounds: BOUNDS,
    fitBoundsOptions: { padding: 20 },
    maxBounds: [
      [-93, 27.5],
      [-80.5, 37.5]
    ],
    maxZoom: 18.5,
    dragRotate: false,
    pitchWithRotate: false,
    cooperativeGestures: scrolls || matchMedia('(max-width: 999px)').matches,
    attributionControl: { compact: true }
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ unit: 'imperial' }), 'bottom-right');
  map.on('click', e => onClick([e.lngLat.lng, e.lngLat.lat]));
  map.on('style.load', () => {
    ready = true;
    /* The radar's map is always dark, like the ones forecasters use, so its colors stay true. That page paints its own. */
    if (!document.body.classList.contains('radar')) {
      wearStreets();
      paintMap();
    }
    onReady();
  });
  /* The map credit starts open, then folds into its button so it doesn't cover a small map. */
  setTimeout(
    () =>
      document
        .querySelector('.maplibregl-ctrl-attrib')
        ?.classList.remove('maplibregl-compact-show'),
    8000
  );
}

/* Snug is for whole-state views with no pin, so the state fills a small map. */
function frame(points, maxZoom, snug) {
  const b = new maplibregl.LngLatBounds();
  points.forEach(p => b.extend(p));
  /* On a computer the map key sits over the top left corner, so frame things beside it. */
  const box = map.getContainer();
  const lay = $('layers');
  const over = lay && getComputedStyle(lay).position === 'absolute';
  const beside = over && box.clientWidth >= 760;
  const under = over && !beside ? Math.min(lay.offsetHeight + 40, box.clientHeight - 200) : 0;
  const low = $('banner') && !$('banner').hidden ? $('banner').offsetHeight : 0;
  map.fitBounds(b, {
    padding: snug
      ? { top: 16, left: 16, right: 16, bottom: low + 14 }
      : {
          top: Math.max(box.clientHeight < 330 ? 16 : box.clientHeight < 460 ? 44 : 60, under),
          left: beside ? lay.offsetWidth + 40 : 50,
          right: 50,
          bottom: low ? low + 26 : box.clientHeight < 330 ? 30 : 60
        },
    maxZoom,
    duration: still.matches ? 0 : 1200
  });
}

/* Is any of this shape on the part of the map that's showing? */
function inView(geom) {
  const b = map.getBounds();
  const w = b.getWest();
  const s = b.getSouth();
  const e = b.getEast();
  const n = b.getNorth();
  return (
    cover(
      {
        shape: [
          [
            [
              [w, s],
              [e, s],
              [e, n],
              [w, n],
              [w, s]
            ]
          ]
        ]
      },
      geom
    ) > 0
  );
}

/* Moves the marker, or takes it away when there is no spot. */
function setPin(c, color = '#e0202b') {
  pin?.remove();
  pin = c ? new maplibregl.Marker({ color }).setLngLat(c).addTo(map) : null;
}

/* LIGHT AND DARK
   The button in the top bar. The colors themselves are in css/colors.css.
   Uses: helpers.js ($, store), map.js (paintMap). */

'use strict';

/* Each page sets this before anything shows. It follows the device until someone picks, and then their pick is kept on this device. */
const isDark = () => document.documentElement.dataset.mode === 'dark';

/* A color from the style sheet, by its name there. */
const tone = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* Switches the whole page to 'light' or 'dark'. */
function setMode(m) {
  document.documentElement.dataset.mode = m;
  const b = $('mode');
  const to = m === 'dark' ? 'Light' : 'Dark';
  b.querySelector('span').textContent = to;
  b.setAttribute('aria-label', `Switch to ${to.toLowerCase()}`);
  document.querySelector('meta[name=theme-color]').content = tone('--sky-1');
  paintMap();
}

/* ---------- The button ---------- */

setMode(isDark() ? 'dark' : 'light');

$('mode').onclick = () => {
  const m = isDark() ? 'light' : 'dark';
  store.set('mode', m);
  setMode(m);
};

/* Is the phone or computer itself set to dark? */
const deviceDark = matchMedia('(prefers-color-scheme: dark)');

deviceDark.addEventListener?.('change', () => {
  if (!store.get('mode')) {
    setMode(deviceDark.matches ? 'dark' : 'light');
  }
});
