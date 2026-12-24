/* MY TOWN: READING A WARNING
   A warning arrives as a long block of capital letters. This file finds the useful parts: the hazard, where the storm is, which
   way it's going, and what to do. It sorts the Weather Service's words. It never writes new ones.
   Uses: shared/settings.js (NWS_SAYS), shared/helpers.js (milesText), shared/geometry.js (miles, COMPASS, heading,
     edgeFrom), shared/time.js (clock), shared/live-data.js (live), answer.js (render). */

'use strict';

/* The Storm Prediction Center's page for a watch, by its number. */
const WATCH = n => `https://www.spc.noaa.gov/products/watch/ww${String(n).padStart(4, '0')}.html`;

/* ---------- Cleaning up the words ---------- */

/* "At 1215 PM EST" and "1245 PM EST /1145 AM CST/" both become Central time: "11:15 AM", "11:45 AM". */
const ZONE = { E: -1, C: 0, M: 1, P: 2 };

/* Changes every time in a warning to Central time. */
function central(text) {
  const shift = (h, m, ap, z) => {
    let t = (+h % 12) + (ap === 'PM' ? 12 : 0) + ZONE[z];
    /* Just after midnight Eastern is the day before here, which would make "Thursday" wrong, so leave it and name the zone. */
    if (t < 0 || t > 23)
      return `${h}:${m || '00'} ${ap} ${{ E: 'Eastern', M: 'Mountain', P: 'Pacific' }[z]}`;
    return `${t % 12 || 12}:${m || '00'} ${t < 12 ? 'AM' : 'PM'}`;
  };
  return text
    .replace(
      /\b\d{1,2}:?\d\d [AP]M [EMP][SD]T \/(\d{1,2}):?(\d\d) ([AP]M) C[SD]T\//g,
      (_, h, m, ap) => shift(h, m, ap, 'C')
    )
    .replace(
      /\b(\d{1,2}):?(\d\d) ([AP]M) C[SD]T \/\d{1,2}:?\d\d [AP]M [EMP][SD]T\//g,
      (_, h, m, ap) => shift(h, m, ap, 'C')
    )
    .replace(/\b(\d{1,2}):?(\d\d)? ([AP]M) ([ECMP])[SD]T\b/g, (_, h, m, ap, z) =>
      shift(h, m, ap, z)
    )
    .replace(/\b(midnight|noon) C[SD]T\b/gi, '$1')
    .replace(/\bnoon E[SD]T\b/gi, '11:00 AM')
    .replace(/\bmidnight E[SD]T\b/gi, 'midnight Eastern');
}

/* Joins broken lines into sentences, without the all-capitals shouting or the leftover dots. */
const tidy = s =>
  central(
    s
      .replace(/\s+/g, ' ')
      .replace(/life- threatening/gi, 'life-threatening')
      .replace(/^[\s.*-]+/, '')
      .trim()
  )
    .replace(/\.\.\.+/g, ', ')
    .replace(/ ,/g, ',');

/* Makes the first letter a capital. */
const cap = s => s && s[0].toUpperCase() + s.slice(1);

/* One labeled part, such as HAZARD or IMPACTS, up to the blank line or next label that ends it. */
function part(text, label) {
  const m = new RegExp(
    `(?:^|\\n)\\s*\\*?\\s*${label}\\.\\.\\.\\s*([\\s\\S]*?)(?=\\n\\s*\\n|\\n\\s*\\* [A-Z]|$)`
  ).exec(text);
  return m ? cap(tidy(m[1])) : '';
}

/* One of the extra facts sent along with a warning. */
const param = (a, k) => a.properties.parameters?.[k]?.[0] || '';

/* Its damage tag, such as CONSIDERABLE or CATASTROPHIC. */
const threatTag = a =>
  ['tornadoDamageThreat', 'flashFloodDamageThreat', 'thunderstormDamageThreat']
    .map(k => param(a, k).toUpperCase())
    .find(Boolean) || '';

/* The Weather Service marks its strongest warnings. These are its own names for them. */
function strong(a) {
  const e = a.properties.event;
  const t = threatTag(a);
  if (t === 'CATASTROPHIC')
    return e === 'Tornado Warning' ? 'Tornado Emergency' : 'Flash Flood Emergency';
  if (t === 'DESTRUCTIVE') return 'Destructive damage threat';
  if (t === 'CONSIDERABLE')
    return e === 'Tornado Warning'
      ? 'Particularly dangerous situation'
      : 'Considerable damage threat';
  return '';
}

/* ---------- Where the storm is ---------- */

/* "2026-12-23T16:54:00-00:00...storm...227DEG...27KT...31.67,-83.21": when, where it came from, how fast, and one or more points. */
function motion(a) {
  const [when, , deg, kt, spots] = param(a, 'eventMotionDescription').split('...');
  const at = (spots || '')
    .trim()
    .split(/\s+/)
    .map(s => s.split(',').map(Number).reverse())
    .filter(p => p.length === 2 && p.every(Number.isFinite));
  const t = new Date(when);
  if (!at.length || isNaN(t) || !/^\d+DEG$/.test(deg) || !/^\d+KT$/.test(kt)) return null;
  /* Their sentence says it best ("moving east at 45 mph"). The numbers are the backup. */
  const said =
    /moving (north|south|east|west|northeast|northwest|southeast|southwest) at (\d+)\s*mph/i.exec(
      (a.properties.description || '').replace(/\s+/g, ' ')
    );
  return {
    t,
    at,
    mph: said ? +said[2] : Math.round((parseInt(kt) * 1.1508) / 5) * 5,
    way: said ? said[1].toLowerCase() : COMPASS[Math.round((parseInt(deg) + 180) / 45) % 8]
  };
}

/* How far away the storm was from this town, and which way it was moving. */
function stormSpot(p, a) {
  const m = motion(a);
  if (!m) return '';
  /* A line of storms has several points, so measure to the closest part of the line. */
  const c =
    m.at.length > 1
      ? edgeFrom(p.c, { type: 'Polygon', coordinates: [m.at] })
      : { d: miles(p.c, m.at[0]), way: heading(p.c, m.at[0]) };
  const where = c.d < 3 ? `very close to ${p.mid}` : `about ${milesText(c.d)} ${c.way} of ${p.mid}`;
  return `At ${clock(m.t)} the ${m.at.length > 1 ? 'line of storms' : 'storm'} was ${where}, ${
    m.mph < 5 ? 'barely moving' : `moving ${m.way} at ${m.mph} mph`
  }.`;
}

/* The town names the warning lists. */
function named(text) {
  const m =
    /(?:locations impacted include|locations that will experience[^.]*?include|will be near|communities[^.]*?include)\s*\.\.\.\s*([\s\S]*?)(?=\n\s*\n|$)/i.exec(
      text
    );
  return m ? tidy(m[1]).replace(/\.$/, '') : '';
}

/* ---------- Everything about one warning ---------- */

/* Every useful fact in one warning, as rows of a name and a value. */
function facts(p, a) {
  const { event, description, instruction } = a.properties;
  const d = description || '';
  const rows = [];
  const add = (k, v) => {
    if (v) {
      rows.push([k, v]);
    }
  };
  if (/HAZARD\.\.\./.test(d)) {
    const now = /(?:^|\n)\*?\s*(At \d[\s\S]*?)(?=\n\s*\n|$)/.exec(d);
    const spot = stormSpot(p, a);
    const haz = part(d, 'HAZARD');
    if (haz !== 'Tornado.') {
      add('What', haz);
    } /* The headline already says that. */
    if (now) {
      add('Right now', tidy(now[1]));
    }
    add(`Measured from ${p.mid}`, spot);
    add('What it can do', part(d, 'IMPACT'));
    add('How they know', part(d, 'SOURCE'));
    if (event !== 'Tornado Warning') {
      add('Tornado', cap(param(a, 'tornadoDetection').toLowerCase()));
    } /* Their own tag, such as "Possible". */
    add('Places named in it', named(d));
  } else if (/WHAT\.\.\./.test(d)) {
    const river = /^Flood Warning$/.test(event) && part(d, 'WHERE');
    add('Where', river);
    add('What', part(d, 'WHAT'));
    add('When', part(d, 'WHEN'));
    add('What it can do', part(d, 'IMPACTS?'));
  }
  /* A few use their own labels, such as TIMING and WINDS in a Red Flag Warning. */
  if (!rows.length) {
    for (const m of d.matchAll(
      /(?:^|\n)\* ([A-Z][A-Z ]{2,30})\.\.\.([\s\S]*?)(?=\n\s*\n|\n\s*\* [A-Z]|$)/g
    )) {
      add(cap(m[1].toLowerCase()), cap(tidy(m[2])));
    }
  }
  /* A short note instead of labeled parts, such as "The storm has weakened. The warning will be allowed to expire." */
  if (!rows.length && !watchNo(a)) {
    add(
      'Latest',
      d
        .trim()
        .split(/\n\s*\n/)
        .slice(0, 2)
        .map(tidy)
        .join(' ')
    );
  }
  /* Their instructions come first. Leave out the notes about other alerts and web pages. */
  const told =
    (instruction || '')
      .split(/\n\s*\n/)
      .filter(
        x =>
          x.trim() &&
          !/remains? in effect|additional information|next statement|weather\.gov/i.test(x)
      )
      .map(tidy)
      .join(' ') ||
    NWS_SAYS[event] ||
    '';
  return { rows, told };
}

/* ---------- Watches ---------- */

/* The Storm Prediction Center's fuller notice for a tornado or severe thunderstorm watch. */
const watchNo = a =>
  / Watch$/.test(a.properties.event) &&
  +(/\bWATCH\s+(?:NUMBER\s+)?(\d{1,4})\b/i.exec(a.properties.description || '')?.[1] || 0);

/* Pulls the times and threats out of a watch's page. */
function readWatch(html, n) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const text = page.body?.textContent || '';
  if (!new RegExp(`Watch Number 0*${n}\\b`, 'i').test(text)) throw new Error('Not that watch');
  const threats =
    /Primary threats include\.\.\.\s*\n([\s\S]*?)(?=\n\s*\n|SUMMARY)/i.exec(text)?.[1] || '';
  const out = [];
  /* Each threat starts at the same indent. A deeper indent carries on the line above. */
  const lines = threats.split('\n').filter(l => l.trim());
  const edge = Math.min(...lines.map(l => l.search(/\S/)));
  for (const l of lines) {
    if (l.search(/\S/) > edge && out.length) {
      out.push(`${out.pop()} ${l.trim()}`);
    } else {
      out.push(l.trim());
    }
  }
  return {
    threats: out,
    summary: tidy(/SUMMARY\.\.\.([\s\S]*?)(?=\n\s*\n)/.exec(text)?.[1] || '')
  };
}

live.watch = {};

/* When we last tried each watch. */
const tried = {};

/* Fetched only for a watch that covers this town, once. After a failed try, wait most of a minute. Without that wait,
   each failure redraws the page, which asks again at once, and the page freezes. */
async function loadWatch(n) {
  if (live.watch[n]?.threats || live.watch[n] === 'loading' || Date.now() - (tried[n] || 0) < 50e3)
    return;
  tried[n] = Date.now();
  live.watch[n] ||= 'loading';
  try {
    const r = await fetch(WATCH(n), { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${r.status} for watch ${n}`);
    live.watch[n] = readWatch(await r.text(), n);
  } catch (e) {
    console.warn('Watch details failed', n, e);
    live.watch[n] = 'failed';
  }
  render();
}

/* MY TOWN: WARNINGS CLOSE BY
   Warnings that don't touch the town but are close enough to mention.
   Uses: shared/settings.js (STALE, RANK), shared/helpers.js (list), shared/geometry.js (cover, edgeFrom),
     shared/live-data.js (live, getJSON, current, codes), shared/places.js (counties, place), warning-cards.js
     (keyOf), start.js (onAlerts). */

'use strict';

/* Next-door states too, since a storm can cross the state line. */
const NEXT_DOOR = `https://api.weather.gov/alerts/active?area=MS,GA,TN,FL&event=${encodeURIComponent(
  RANK.join(',')
)}`;

/* Miles. Storms move toward you, so they count from farther away. Flooded ground doesn't move. */
const CLOSE = 30;

/* Miles, for floods. */
const CLOSE_FLOOD = 10;

/* Gets the warnings next door. If this fails, the page just doesn't list them. */
async function refreshNext() {
  try {
    const j = await getJSON(NEXT_DOOR);
    if (Array.isArray(j.features)) {
      live.next = j.features;
      live.nextAt = Date.now();
      onAlerts();
    }
  } catch (e) {
    console.warn('Next-door warnings failed', e);
  }
}

/* Every warning we know about, here and next door, each one once. */
function everywhere() {
  /* With no town picked, the map is only about Alabama. */
  if (!place) return current().filter(a => codes(a).some(u => counties.byId[u]));
  /* The two lists load at different moments, so one can hold an older copy of the same drawn warning. Keep the newest. */
  const next = Date.now() - (live.nextAt || 0) < STALE ? current(live.next) : [];
  const seen = new Set();
  const id = a => (a.geometry ? keyOf(a) : a.properties.id);
  return [...current(), ...next]
    .sort((a, b) => new Date(b.properties.sent) - new Date(a.properties.sent))
    .filter(a => !seen.has(id(a)) && seen.add(id(a)));
}

/* The urgent ones near this town, most urgent first. */
function closeBy(p, found) {
  const mine = new Set(found.map(x => keyOf(x.a)));
  const out = [];
  for (const a of everywhere()) {
    if (
      !a.geometry ||
      !RANK.includes(a.properties.event) ||
      mine.has(keyOf(a)) ||
      cover(p, a.geometry)
    )
      continue;
    const e = edgeFrom(p.c, a.geometry);
    const co = p.co.filter(id => codes(a).includes(id));
    if (e && (e.d <= (/Flood/.test(a.properties.event) ? CLOSE_FLOOD : CLOSE) || co.length)) {
      out.push({ a, ...e, co });
    }
  }
  return out.sort(
    (x, y) => RANK.indexOf(x.a.properties.event) - RANK.indexOf(y.a.properties.event) || x.d - y.d
  );
}

/* Full names for the states next door. */
const STATE = { MS: 'Mississippi', GA: 'Georgia', TN: 'Tennessee', FL: 'Florida' };

/* "Geneva County, and Holmes and Jackson counties in Florida", from the Weather Service's own list. */
const covers = a => {
  const by = {};
  for (const x of (a.properties.areaDesc || '').split(';')) {
    const m = /^\s*(.+), ([A-Z]{2})\s*$/.exec(x);
    if (m) {
      (by[m[2]] ??= []).push(m[1]);
    }
  }
  const parts = Object.entries(by)
    .sort(([x], [y]) => (y === 'AL') - (x === 'AL'))
    .map(
      ([s, c]) =>
        `${list(c)} ${c.length > 1 ? 'counties' : 'County'}${STATE[s] ? ` in ${STATE[s]}` : ''}`
    );
  return parts.length && Object.values(by).flat().length <= 8
    ? `It covers part of ${parts.join(', and ')}.`
    : '';
};

/* MY TOWN: THE WARNING CARDS
   The cards under the headline that open for more.
   Uses: shared/helpers.js (el), shared/time.js (formatDate, clock, dayKey, dateOf), shared/live-data.js (live),
     shared/map.js (map), warning-details.js (WATCH, param, facts, watchNo), live-map.js (EVENTS, showWarning). */

'use strict';

/* Stays the same when an alert is updated, so a card the reader opened stays open. */
const keyOf = a => param(a, 'VTEC').split('.').slice(2, 6).join('.') || a.properties.id;

/* Which cards are open. */
const opened = new Map();

/* A card with a title that opens and closes, and remembers which it was. */
function fold(key, title, open, ...kids) {
  const d = el(
    'details',
    { open: opened.get(key) ?? open },
    el('summary', {}, ...[title].flat()),
    ...kids
  );
  d.ontoggle = () => opened.set(key, d.open);
  return d;
}

/* The Weather Service breaks its lines for old screens, which looks ragged on a phone. Every word stays the same: only the breaks inside a sentence go. */
const unwrap = s => s.replace(/([^\n])\n(?![\s*-]|[A-Z ]+\.\.\.)/g, '$1 ');

/* Everything inside one warning's card. */
function inside(p, a, how = '') {
  const { rows, told } = facts(p, a);
  const n = watchNo(a);
  const k = keyOf(a);
  const out = [];
  const w = n && live.watch[n];
  const dl = el('dl');
  const row = (t, ...v) => dl.append(el('dt', { textContent: t }), el('dd', {}, ...v));
  if (told && how !== 'top') {
    row(how === 'near' ? "If you're in the warned area" : 'What to do', told);
  }
  for (const [t, v] of rows) {
    if (t !== 'Places named in it') {
      row(t, v);
    }
  }
  if (w?.threats) {
    if (w.threats.length) {
      row('What could happen', el('ul', {}, ...w.threats.map(t => el('li', { textContent: t }))));
    }
    if (w.summary) {
      row("What's going on", w.summary);
    }
    dl.append(
      el(
        'dd',
        { className: 'fine' },
        'Word for word from the Storm Prediction Center: ',
        el('a', { href: WATCH(n), textContent: `Watch ${n}` })
      )
    );
  } else if (n) {
    row(
      'What could happen',
      w === 'failed' ? "The details can't be loaded right now. " : 'Getting the details…',
      w === 'failed'
        ? el('a', { href: WATCH(n), textContent: 'See them at the Storm Prediction Center' })
        : ''
    );
  }
  if (dl.children.length) {
    out.push(dl);
  }
  const places = rows.find(r => r[0] === 'Places named in it')?.[1];
  if (places) {
    out.push(
      fold(`${k} places`, 'Places named in it', false, el('p', { textContent: `${places}.` }))
    );
  }
  const { senderName, sent, description, instruction, headline } = a.properties;
  out.push(
    fold(
      `${k} text`,
      'Full official text',
      false,
      el('p', {
        className: 'raw',
        textContent: unwrap(
          [description, instruction].filter(Boolean).join('\n\n') || headline || ''
        )
      })
    )
  );
  const at = new Date(sent);
  const foot = el('p', {
    className: 'fine',
    textContent: `From ${(senderName || 'the National Weather Service').replace(
      /^NWS (.+) [A-Z]{2}$/,
      'the Weather Service in $1'
    )}, ${clock(at)}${
      dayKey(at) === dayKey(new Date())
        ? ''
        : ` ${formatDate(at, { weekday: 'long' })}, ${dateOf(at)}`
    }.`
  });
  if (EVENTS[a.properties.event] && map) {
    out.push(
      el('button', {
        type: 'button',
        textContent: 'Show it on the map',
        onclick: () => showWarning(a)
      })
    );
  }
  out.push(foot);
  return out;
}

/* One line that says the most: the hazard, or the first threat in a watch. */
function gistOf(p, a) {
  const w = live.watch[watchNo(a)];
  return w?.threats?.[0]
    ? `${w.threats[0]}.`
    : facts(p, a).rows.find(r => r[0] === 'What' || r[0] === 'Latest')?.[1] || '';
}

/* MY TOWN: THE FORECAST
   The Weather Service's forecast for the town, in its own words. We never write our own forecast.
   Uses: shared/settings.js (REFRESH), shared/helpers.js (el), shared/geometry.js (miles), shared/time.js
     (formatDate, clock, dayKey, dateOf), shared/live-data.js (getJSON), shared/places.js (towns, place),
     warning-cards.js (fold), statewide.js (loadParts), answer.js (render, swap). */

'use strict';

/* The Weather Service's data address. */
const NWS = 'https://api.weather.gov/';

/* One day, in thousandths of a second. */
const DAY = 24 * 36e5;

/* The Weather Service's forecast answers with an error now and then, and is usually fine a moment later. */
const twice = url =>
  getJSON(url).catch(() => new Promise(r => setTimeout(r, 2000)).then(() => getJSON(url)));

/* " Friday, December 25" when it isn't today, or nothing when it is. */
const weekday = d =>
  dayKey(d) === dayKey(new Date()) ? '' : ` ${formatDate(d, { weekday: 'long' })}, ${dateOf(d)}`;

/* ---------- The town's forecast ---------- */

/* The About page promises that someone's own spot never leaves their device, so a spot gets the forecast for the closest town. */
const townFor = p =>
  p.town
    ? { n: p.mid, c: p.c }
    : towns.map(t => ({ n: t.n, c: t.c, d: miles(t.c, p.c) })).sort((a, b) => a.d - b.d)[0];

/* Asks which forecast covers this spot, then downloads it. Gives back false if either step fails. */
async function loadTown(p) {
  try {
    const [x, y] = townFor(p).c.map(n => +n.toFixed(4));
    const d = await twice(`${NWS}points/${y},${x}`);
    const f = (await twice(d.properties.forecast)).properties;
    if (!Array.isArray(f?.periods) || !f.periods.length) throw new Error('No forecast');
    p.forecast = { list: f.periods, at: new Date(f.updateTime || f.generatedAt) };
    return true;
  } catch (e) {
    console.warn('Forecast failed', e);
    return false;
  } finally {
    p.asked = true;
  }
}

/* Writes the forecast on the page. */
function renderForecast() {
  const p = place;
  const spot = townFor(p);
  const f = p.forecast && Date.now() - p.forecast.at < DAY ? p.forecast : null;
  const [now, ...rest] = f ? f.list.filter(x => new Date(x.endTime) > new Date()) : [];
  const temp = x =>
    el(
      'strong',
      {},
      el('small', { textContent: x.isDaytime ? 'High ' : 'Low ' }),
      `${x.temperature}°`
    );
  /* The Weather Service names each part of the week, and we put its date under it. "Tonight" and "Christmas Day" get the weekday too. */
  const date = x => {
    const d = new Date(x.startTime);
    const w = formatDate(d, { weekday: 'long' });
    return el('small', {
      textContent: x.name.includes(w)
        ? dateOf(d)
        : x === now
        ? `${w}, ${dateOf(d)}`
        : `${w.slice(0, 3)}, ${dateOf(d, 'short')}`
    });
  };
  const rows = xs =>
    el(
      'ul',
      { className: 'next' },
      ...xs.map(x =>
        el(
          'li',
          {},
          el('span', {}, el('b', { textContent: x.name }), date(x)),
          el('span', { textContent: x.shortForecast }),
          temp(x)
        )
      )
    );
  swap('forecast', [
    el(
      'header',
      {},
      el('h2', { textContent: `Forecast for ${spot.n}${p.town ? '' : ', the closest town'}` }),
      el('a', {
        href: `https://forecast.weather.gov/MapClick.php?lat=${spot.c[1].toFixed(
          4
        )}&lon=${spot.c[0].toFixed(4)}`,
        textContent: 'National Weather Service'
      })
    ),
    ...(now
      ? [
          el(
            'article',
            { className: 'first' },
            el('div', {}, el('h3', {}, now.name, date(now)), temp(now)),
            el('p', { textContent: now.detailedForecast || now.shortForecast })
          ),
          rows(rest.slice(0, 4)),
          rest.length > 4 ? fold('week', 'The rest of the week', false, rows(rest.slice(4))) : '',
          el('p', {
            className: 'fine',
            textContent: `Updated ${clock(f.at)}${weekday(f.at)}, Central time.`
          })
        ]
      : [
          el('p', {
            textContent: p.asked
              ? "The forecast can't be checked right now. Trying again every minute."
              : 'Getting the forecast…'
          })
        ])
  ]);
}

/* ---------- Keeping it fresh ---------- */

/* Again every 10 minutes, or in a minute if something is missing. Only what's on the page is asked for. */
let forecastTimer = 0;

/* When it was last asked for. */
let forecastAt = 0;

/* Gets it again and sets a timer for the next time. */
async function refreshForecast() {
  clearTimeout(forecastTimer);
  forecastAt = Date.now();
  const p = place;
  const good = p ? await loadTown(p) : await loadParts();
  if (p !== place) return;
  render();
  clearTimeout(forecastTimer);
  forecastTimer = setTimeout(refreshForecast, (good ? 10 : 1) * REFRESH);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && forecastAt && Date.now() - forecastAt > 10 * REFRESH) {
    refreshForecast();
  }
});

/* MY TOWN: ALL OF ALABAMA
   What shows before anyone picks a town: every warning in the state, and what each Weather Service office says.
   Uses: shared/settings.js (REFRESH, STALE, RANK), shared/helpers.js ($, el, list), shared/time.js (clock, until),
     shared/live-data.js (live, endOf, current, codes), shared/places.js (counties, countyWord),
     shared/little-map.js (SV, stateArt), warning-details.js (central, strong), warning-cards.js (fold), forecast.js
     (NWS, DAY, twice, weekday), answer.js (notClear, checked, swatch, swap). */

'use strict';

/* Each Weather Service office's part of Alabama. The counties come from data/counties.json, and the cities are all inside them. */
const PARTS = [
  {
    o: 'HUN',
    name: 'North Alabama',
    cities: 'Huntsville, Florence, Decatur',
    from: 'Huntsville office',
    also: ''
  },
  {
    o: 'BMX',
    name: 'Central Alabama',
    cities: 'Birmingham, Tuscaloosa, Montgomery, Auburn',
    from: 'Birmingham office',
    also: ''
  },
  {
    o: 'MOB',
    name: 'South Alabama',
    cities: 'Mobile, Gulf Shores, Andalusia',
    from: 'Mobile office',
    also: ' It also covers parts of Mississippi and Florida.'
  },
  {
    o: 'TAE',
    name: 'Southeast Alabama',
    cities: 'Dothan, Enterprise, Ozark',
    from: 'Tallahassee office',
    also: ' It also covers parts of Florida and Georgia.'
  }
];

/* ---------- What the forecasters say ---------- */

/* The "Key Messages" at the top of each office's forecast discussion. The words stay the same. Only the line breaks go, and times turn into Central. */
function keyMessages(text) {
  const [, when = '', body = ''] =
    /\.KEY MESSAGES\.*[^\n]*\n(?:\s*((?:Issued|Updated) at [^\n]*)\n)?([\s\S]*?)\n\s*&&/i.exec(
      text
    ) || [];
  const items = [];
  for (const line of body
    .split('\n')
    .map(s => s.trimEnd())
    .filter(Boolean)) {
    const next = /^\s*[-*]\s+(.*)$/.exec(line);
    if (next || !items.length) {
      items.push((next ? next[1] : line).trim());
    } else {
      items[items.length - 1] += ` ${line.trim()}`;
    }
  }
  return {
    items: items.map(s => central(s).replace(/(\d+:\d\d [AP]M) ?\/ ?\1/g, '$1')),
    at: issued(when)
  };
}

/* "Updated at 648 PM EST Wed Dec 23 2026". An office can send the same messages again hours later, so this is the time that counts. */
function issued(s) {
  const t = /at (\d{1,2})(\d\d) ([AP])M ([EC])([SD])T \w+ (\w{3}) (\d{1,2}) (\d{4})/i.exec(s);
  const month = t
    ? ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(
        t[6].toLowerCase()
      )
    : -1;
  if (month < 0) return null;
  return new Date(
    Date.UTC(
      +t[8],
      month,
      +t[7],
      (t[1] % 12) +
        (/p/i.test(t[3]) ? 12 : 0) +
        (/e/i.test(t[4]) ? 5 : 6) -
        (/d/i.test(t[5]) ? 1 : 0),
      +t[2]
    )
  );
}

live.parts = {};

/* Downloads the latest discussion from each office. */
async function loadParts() {
  await Promise.all(
    PARTS.map(async ({ o }) => {
      try {
        const d = await twice(`${NWS}products/types/AFD/locations/${o}/latest`);
        const k = keyMessages(d.productText);
        if (!k.items.length) throw new Error('No key messages');
        live.parts[o] = { items: k.items, at: k.at || new Date(d.issuanceTime), got: Date.now() };
      } catch (e) {
        console.warn('Key messages failed', o, e);
      }
    })
  );
  live.partsTried = true;
  return PARTS.every(({ o }) => live.parts[o] && Date.now() - live.parts[o].got < 10 * REFRESH);
}

/* How old it is comes before the words, since an old one can mention a watch that has already ended. */
function written(d) {
  const h = Math.floor((Date.now() - d) / 36e5);
  const old = h >= 6;
  return el('p', {
    className: old ? 'age old' : 'age',
    textContent: `Written at ${clock(d)}${weekday(d)}${
      h < 1 ? '' : `, ${h} hour${h > 1 ? 's' : ''} ago`
    }.${old ? ' Some of it may be out of date.' : ''}`
  });
}

/* The little maps, kept so they're only drawn once. */
const art = {};

/* One office's card: a little map and its key messages. */
function partCard({ o, name, cities, from, also }) {
  const k = live.parts[o];
  const good = k && Date.now() - k.at < DAY;
  if (!art[o]) {
    art[o] = document.createElementNS(SV, 'svg');
    art[o].setAttribute('aria-hidden', 'true');
    stateArt(
      art[o],
      100,
      148,
      counties.features.filter(f => f.properties.o === o).map(f => f.properties.id)
    );
  }
  return el(
    'article',
    { className: 'part' },
    el(
      'header',
      {},
      art[o].cloneNode(true),
      el('div', {}, el('h3', { textContent: name }), el('p', { textContent: cities }))
    ),
    ...(good
      ? [written(k.at), el('ul', {}, ...k.items.map(textContent => el('li', { textContent })))]
      : [
          el('p', {
            textContent: live.partsTried
              ? "This forecast can't be loaded right now."
              : 'Getting the forecast…'
          })
        ]),
    el(
      'p',
      { className: 'fine' },
      el('a', { href: `https://www.weather.gov/${o.toLowerCase()}/`, textContent: from }),
      `.${also}`
    )
  );
}

/* ---------- Every warning in Alabama ---------- */

/* Every warning and watch in the state, with its counties. The ones the Weather Service marked stronger get their own line, so an emergency is never hidden in a list. */
function inAlabama() {
  const groups = new Map();
  for (const a of current()) {
    const e = a.properties.event;
    const tag = strong(a);
    const title = tag ? `${e}: ${tag}` : e;
    const u = codes(a);
    const co = counties.features
      .filter(f => u.includes(f.properties.id) || f.properties.z.some(z => u.includes(z)))
      .map(f => f.properties.name);
    if (!/ (Warning|Watch)$/.test(e) || !co.length) continue;
    const g = groups.get(title) || { title, e, tag, co: new Set(), ends: new Set(), drawn: false };
    co.forEach(c => g.co.add(c));
    g.ends.add(until(endOf(a)));
    g.drawn ||= !!a.geometry;
    groups.set(title, g);
  }
  const rank = g =>
    (RANK.includes(g.e) ? RANK.indexOf(g.e) : / Warning$/.test(g.e) ? 10 : 20) * 10 +
    (/Emergency/.test(g.tag) ? 0 : /^(Destr|Part)/.test(g.tag) ? 1 : g.tag ? 2 : 3);
  return [...groups.values()].sort((x, y) => rank(x) - rank(y));
}

/* One line in the list of warnings, with its counties. */
function nowRow(g) {
  const names = [...g.co].sort();
  const many = names.length > 10;
  const end = g.ends.size === 1 ? `, until ${[...g.ends][0]}` : '';
  const head = el('b', {}, g.e === 'Flood Warning' ? '' : swatch(g.e), g.title);
  const of = g.drawn ? (names.length > 1 ? 'Parts of ' : 'Part of ') : '';
  return el(
    'li',
    { className: / Watch$/.test(g.e) ? 'watch' : 'warning' },
    many
      ? fold(
          `now ${g.title}`,
          el('span', {}, head, `${of}${names.length} counties${end}`),
          false,
          el('p', { textContent: `${list(names)}.` })
        )
      : el('p', {}, head, `${of}${countyWord(names)}${end}`)
  );
}

/* Writes the whole section. */
function landing() {
  if (!counties) return;
  const fresh = live.alertsAt && Date.now() - live.alertsAt < STALE;
  const rows = fresh ? inAlabama() : [];
  swap('now', [
    el('h2', {
      textContent: !live.tried
        ? 'Checking Alabama…'
        : !fresh
        ? "Warnings can't be checked right now"
        : rows.length
        ? 'Alabama right now'
        : 'No warnings or watches in Alabama right now'
    }),
    live.tried && !fresh ? el('p', {}, ...notClear()) : '',
    rows.length ? el('ul', {}, ...rows.map(nowRow)) : '',
    el(
      'p',
      { className: 'fine' },
      el('a', { href: 'https://www.weather.gov/', textContent: 'National Weather Service' }),
      `. ${live.tried ? checked(fresh) : ''}`
    )
  ]);
  $('now').classList.toggle('unsure', !!live.tried && !fresh);
  swap('parts', PARTS.map(partCard));
}

/* MY TOWN: STORM RISK DATA
   Downloads the Storm Prediction Center's outlooks and finds the town's number on each one.
   Every number comes from them. Never make one up or work one out.
   Uses: shared/settings.js (REFRESH), shared/geometry.js (cover), shared/time.js (timeFromSpc), shared/live-data.js
     (live, getJSON, goodMap, refreshRisk), warning-details.js (tidy), answer.js (render), start.js (onRisk). */

'use strict';

/* ---------- The official words ---------- */

/* One threat map: THREAT(1, 'torn') is today's tornado map. */
const THREAT = (d, k) => `https://www.spc.noaa.gov/products/outlook/day${d}otlk_${k}.lyr.geojson`;

/* What each percentage is the chance of (what) comes from the legend on the Storm Prediction Center's own maps: "Probability of a tornado within
   25 miles of a point", "damaging thunderstorm winds or wind gusts of 50 knots or higher" (58 mph), "one inch diameter hail or larger". */
const KINDS = {
  torn: { name: 'Tornado', area: 'tornado', what: 'a tornado', top: 3 },
  wind: {
    name: 'Damaging wind',
    area: 'damaging wind',
    what: 'damaging thunderstorm winds, or gusts of 58 mph or higher',
    top: 3
  },
  hail: { name: 'Large hail', area: 'large hail', what: 'hail 1 inch across or larger', top: 2 },
  prob: {
    name: 'Any severe weather',
    area: 'severe weather',
    what: 'severe weather: a tornado, damaging wind or large hail',
    top: 2
  }
};

/* Which maps exist for each day. Day 3 has one map for all severe weather. */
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

/* The page with the forecaster's own summary. */
const WORDS = d => `https://www.spc.noaa.gov/products/outlook/day${d}otlk.html`;

/* ---------- What we know right now ---------- */

/* One hour, in thousandths of a second. */
const HOUR = 36e5;

/* How long an outlook can go without being checked again. */
const FRESH = 60 * 60e3;

/* An outlook can be upgraded during the day, so don't keep showing one we haven't been able to recheck. */
live.threat = [{}, {}, {}];

/* Which day is showing: 0 is day 1. */
let day = 0;

/* The outlines of Alabama and its neighbors, for drawing. */
let states = null;

/* ---------- Reading one map ---------- */

/* When an outlook was made and which hours it covers. */
const about = fs => fs?.find(f => f.properties?.VALID)?.properties;

/* "0.05" on their map means 5 percent. */
const pctOf = f => Math.round(parseFloat(f.properties.LABEL) * 100) || 0;

/* '0.05' is 5. Anything that isn't a percent is 0. */
const bigOf = f => +(/^CIG(\d)/.exec(f.properties.LABEL)?.[1] || 0);

/* Gets every tornado, wind and hail map. */
async function refreshThreats() {
  await Promise.all(
    DAYS.flatMap((kinds, i) =>
      kinds.map(async k => {
        try {
          const j = await getJSON(THREAT(i + 1, k));
          if (!goodMap(j.features)) throw new Error('No threat map');
          live.threat[i][k] = j.features;
        } catch (e) {
          console.warn('Threat map failed', i + 1, k, e);
        }
      })
    )
  );
  live.threatTried = true;
  onRisk();
}

/* The areas on one map. Null when it's missing, out of date, or isn't from the same outlook as the risk level. */
function areasOf(i, k) {
  const fs = live.threat[i]?.[k];
  const mine = about(fs);
  const main = about(live.risk[i]);
  return mine && main && mine.ISSUE === main.ISSUE && timeFromSpc(mine.EXPIRE) > new Date()
    ? fs
    : null;
}

/* The highest number that touches any part of the town. */
function threatFor(p, i, k) {
  const fs = areasOf(i, k);
  const out = { pct: 0, big: 0 };
  if (!fs) return null;
  for (const f of fs) {
    const pct = pctOf(f);
    const big = bigOf(f);
    if (big ? big <= out.big : !(pct > out.pct)) continue;
    const c = cover(p, f.geometry);
    if (c && big) {
      out.big = big;
    } else if (c) {
      out.pct = pct;
      out.part = c === 1;
    }
  }
  if (!out.pct) {
    out.big = 0;
  }
  return out;
}

/* ---------- The forecaster's summary ---------- */

/* The forecaster's own summary for a day. It's for the whole country, so the page says so. */
live.words = [null, null, null];

/* Gets the forecaster's summary for each day. */
async function refreshWords() {
  await Promise.all(
    [1, 2, 3].map(async (d, i) => {
      try {
        const r = await fetch(WORDS(d), { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(`${r.status} for outlook ${d}`);
        const text =
          new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('pre')
            ?.textContent || '';
        const [, from, to] = /Valid (\d{6})Z - (\d{6})Z/.exec(text) || [];
        const said = /\.\.\.SUMMARY\.\.\.\s*\n([\s\S]*?)(?=\n\s*\n)/.exec(text)?.[1];
        live.words[i] = from && said ? { from, to, said: tidy(said) } : null;
      } catch (e) {
        console.warn('Outlook summary failed', d, e);
      }
    })
  );
  render();
}

/* Only when it covers the same hours as the map, so an old summary never sits next to a new map. */
function summaryFor(i) {
  const w = live.words[i];
  const m = about(live.risk[i]);
  return w && m && w.from === m.VALID.slice(6, 12) && w.to === m.EXPIRE.slice(6, 12) ? w.said : '';
}

/* ---------- Keeping it fresh ---------- */

/* Everything again every 10 minutes, or in a minute if something is missing or the maps are from different outlooks. */
let stormTimer = 0;

/* When they were last asked for. */
let stormsAt = 0;

/* Gets all of the above, then draws the section again. */
async function refreshStorms() {
  clearTimeout(stormTimer);
  stormsAt = Date.now();
  if (!states) {
    getJSON('data/states.json').then(
      s => {
        states = Object.fromEntries(
          Object.entries(s).map(([k, rings]) => [k, rings.map(r => [r])])
        );
        render();
      },
      e => console.warn('State lines failed', e)
    );
  }
  await Promise.all([refreshRisk(), refreshThreats(), refreshWords()]);
  const whole =
    states &&
    DAYS.every(
      (kinds, i) =>
        live.riskAt[i] >= stormsAt &&
        kinds.every(k => about(live.threat[i][k])?.ISSUE === about(live.risk[i])?.ISSUE)
    );
  clearTimeout(stormTimer);
  stormTimer = setTimeout(refreshStorms, (whole ? 10 : 1) * REFRESH);
}

/* Starts it, and checks again when someone comes back to the tab. */
function keepStormsFresh() {
  refreshStorms();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - stormsAt > 10 * REFRESH) {
      refreshStorms();
    }
  });
}

/* MY TOWN: DRAWING A STORM RISK MAP
   These maps are drawn from shapes, not pictures, so they stay sharp and can mark the town.
   Uses: shared/settings.js (LEVELS, COLORS, CITIES), shared/helpers.js ($, el), shared/geometry.js (polysOf,
     inPolys), shared/places.js (counties), shared/search.js (shortName), risk-data.js (KINDS, states, pctOf,
     bigOf). */

'use strict';

/* Alabama and its neighbors, in the Storm Prediction Center's own colors, with county lines, the big cities and a label on every area.
   VIEW is the part of the map that's drawn. The live map uses it too, to step back far enough. */
const VIEW = { w: -90.1, e: -83.3, s: 29.95, n: 35.75, x: 84.2, y: 100 };

/* How wide the drawing is. */
const WIDE = (VIEW.e - VIEW.w) * VIEW.x;

/* How tall it is. */
const TALL = (VIEW.n - VIEW.s) * VIEW.y;

/* Turns a spot on the earth into a spot on the drawing. */
const px = ([x, y]) => [(x - VIEW.w) * VIEW.x, (VIEW.n - y) * VIEW.y];

/* Uses their color if it's a real one, or else ours. */
const color = (c, other) => (/^#[0-9a-f]{6}$/i.test(c) ? c : other);

/* ---------- Drawing tools ---------- */

/* The same as px, written the way a drawing needs it. */
const dot = p =>
  px(p)
    .map(n => Math.round(n * 2) / 2)
    .join();

/* Turns polygons into one line a drawing can follow. */
const path = polys =>
  polys
    .map(p =>
      p
        .map(r => {
          let last = '';
          return `M${r
            .map(dot)
            .filter(q => q !== last && (last = q))
            .join('L')}Z`;
        })
        .join('')
    )
    .join('');

/* Like el, but for pieces of a drawing. */
function svgEl(tag, attrs = {}, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

/* Never shown. It's only here to measure how wide words are. */
const pen = document.createElement('canvas').getContext('2d');

/* About how wide a map is on screen, so the words on it come out at a readable size. */
const PLAN = 400;

/* ---------- The map ---------- */

/* The land is the same on every map, so it's drawn once and each map points to it. */
function ground() {
  if ($('ground')) return;
  const next = Object.entries(states)
    .filter(([s]) => s !== 'AL')
    .map(([, p]) => path(p))
    .join('');
  const all = counties.features.map(f => path(f.geometry.coordinates)).join('');
  /* The state's edge is every bit of county line with a county on only one side. Neighbors don't always share the same points, so look just past both sides. */
  const boxes = counties.features.map(f => {
    const ps = f.geometry.coordinates;
    const q = ps.flat(2);
    const xs = q.map(p => p[0]);
    const ys = q.map(p => p[1]);
    return { ps, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  const land = (x, y) => {
    const p = [VIEW.w + x / VIEW.x, VIEW.n - y / VIEW.y];
    return boxes.some(
      ({ ps, b }) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3] && inPolys(p, ps)
    );
  };
  const sides = new Map();
  for (const f of counties.features) {
    for (const p of f.geometry.coordinates) {
      for (const r of p) {
        for (let i = 1; i < r.length; i++) {
          const a = dot(r[i - 1]);
          const b = dot(r[i]);
          const k = a < b ? `${a} ${b}` : `${b} ${a}`;
          if (a !== b) {
            sides.set(k, (sides.get(k) || 0) + 1);
          }
        }
      }
    }
  }
  const edge = [...sides]
    .filter(x => x[1] === 1)
    .map(x => x[0].split(' '))
    .filter(([a, b]) => {
      const [x1, y1] = a.split(',').map(Number);
      const [x2, y2] = b.split(',').map(Number);
      const n = Math.hypot(x2 - x1, y2 - y1);
      const ox = ((y2 - y1) / n) * 1.6;
      const oy = ((x1 - x2) / n) * 1.6;
      const mx = (x1 + x2) / 2;
      const mercatorY = (y1 + y2) / 2;
      return !(land(mx + ox, mercatorY + oy) && land(mx - ox, mercatorY - oy));
    })
    .map(([a, b]) => `M${a}L${b}`)
    .join('');
  document.body.append(
    svgEl(
      'svg',
      { id: 'ground', width: 0, height: 0, 'aria-hidden': 'true' },
      svgEl(
        'defs',
        {},
        svgEl('path', { id: 'g-next', d: next }),
        svgEl('path', { id: 'g-al', d: all }),
        svgEl('path', { id: 'g-edge', d: edge })
      )
    )
  );
}

/* One map: k is which threat (cat is the risk level), fs its areas and r the town's risk. It draws the land first, then the areas, the cities and last the town. */
function stormMap(p, k, fs, r, says, j) {
  ground();
  const u = WIDE / PLAN;
  const cat = k === 'cat';
  const size = f => (cat ? LEVELS[f.properties.LABEL][0] : pctOf(f));
  const fam = getComputedStyle(document.body).fontFamily;
  const use = (id, cls, wide) =>
    svgEl('use', { href: `#${id}`, class: cls, ...(wide ? { 'stroke-width': wide * u } : {}) });
  const areas = fs.filter(size).sort((a, b) => size(a) - size(b));
  const stripes = cat ? [] : fs.filter(bigOf);
  const id = `st-${k}${j}`;
  const svg = svgEl('svg', {
    viewBox: `0 0 ${WIDE.toFixed(0)} ${TALL.toFixed(0)}`,
    class: 'storm',
    role: 'img',
    'aria-label': `${cat ? 'Storm risk' : KINDS[k].name} map. ${says}`
  });
  svg.append(
    svgEl(
      'defs',
      {},
      svgEl(
        'pattern',
        {
          id,
          width: 7 * u,
          height: 7 * u,
          patternUnits: 'userSpaceOnUse',
          patternTransform: 'rotate(45)'
        },
        svgEl('path', {
          d: `M0,0V${7 * u}`,
          stroke: '#111',
          'stroke-width': 1.7 * u,
          'stroke-opacity': 0.5
        })
      )
    ),
    use('g-next', 'land'),
    use('g-al', 'al')
  );
  for (const f of areas) {
    svg.append(
      svgEl('path', {
        d: path(polysOf(f.geometry)),
        class: 'area',
        fill: cat ? COLORS[size(f)] : color(f.properties.fill, '#c5a392'),
        'fill-rule': 'evenodd',
        stroke: cat ? '#3c4552' : color(f.properties.stroke, '#8b4726'),
        'stroke-width': 2 * u
      })
    );
  }
  for (const f of stripes) {
    svg.append(
      svgEl('path', { d: path(polysOf(f.geometry)), fill: `url(#${id})`, 'fill-rule': 'evenodd' })
    );
  }
  svg.append(
    use('g-al', 'co', 0.8),
    use('g-next', 'st', 1.2),
    use('g-edge', 'edge', 2.8),
    svgEl('path', {
      d: p.co.map(c => path(counties.byId[c].geometry.coordinates)).join(''),
      class: 'home',
      'stroke-width': 2.2 * u
    })
  );
  /* Names go on in order of need: the town, then each area, then the big cities wherever there's room left. */
  const taken = [];
  const hits = b => taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  const fits = b => b[0] > 2 * u && b[2] < WIDE - 2 * u && b[1] > 2 * u && b[3] < TALL - 2 * u;
  const wide = (t, s, w = 800) => {
    pen.font = `${w} ${s}px ${fam}`;
    return pen.measureText(t).width;
  };
  const [cx, cy] = px(p.c);
  const name = p.town ? shortName(p.name) : 'You';
  const s = 15 * u;
  const w = wide(name, s) + 14 * u;
  const h = 24 * u;
  const gap = 11 * u;
  const mid = Math.min(WIDE - w - 3 * u, Math.max(3 * u, cx - w / 2));
  const spots = [
    [cx + gap, cy - h / 2],
    [cx - gap - w, cy - h / 2],
    [mid, cy - gap - h],
    [mid, cy + gap]
  ].map(([a, b]) => [a, b, a + w, b + h]);
  const me = spots.find(fits) || spots[2];
  taken.push(me, [cx - 9 * u, cy - 9 * u, cx + 9 * u, cy + 9 * u]);
  /* The cities' dots, so an area's label never covers one. A dot already under the town's name is left out. */
  const cities = CITIES.filter(c => c[0] !== name)
    .map(([c, a, b]) => {
      const [x, y] = px([a, b]);
      return { c, x, y, b: [x - 4 * u, y - 4 * u, x + 4 * u, y + 4 * u] };
    })
    .filter(c => !hits(c.b));
  taken.push(...cities.map(c => c.b));
  /* A clear spot for each area's label: the point deepest inside its own band. */
  const pts = [];
  for (let a = VIEW.w + 0.2; a < VIEW.e - 0.1; a += 0.27) {
    for (let b = VIEW.s + 0.15; b < VIEW.n - 0.1; b += 0.27) {
      const [x, y] = px([a, b]);
      pts.push({
        x,
        y,
        n: Math.max(0, ...areas.filter(f => inPolys([a, b], polysOf(f.geometry))).map(size))
      });
    }
  }
  for (const n of [...new Set(pts.map(q => q.n))].filter(Boolean).sort((a, b) => b - a)) {
    const t = cat ? Object.values(LEVELS)[n - 1][1] : `${n}%`;
    const fs = 14 * u;
    const bw = wide(t, fs) + 12 * u;
    const bh = 22 * u;
    const best = pts
      .filter(q => q.n === n)
      .map(q => ({ ...q, b: [q.x - bw / 2, q.y - bh / 2, q.x + bw / 2, q.y + bh / 2] }))
      .filter(q => fits(q.b) && !hits(q.b))
      .map(q => ({
        ...q,
        r: Math.min(
          q.x,
          WIDE - q.x,
          q.y,
          TALL - q.y,
          ...pts.filter(z => z.n !== n).map(z => Math.hypot(z.x - q.x, (z.y - q.y) * 1.3))
        )
      }))
      .sort((a, b) => b.r - a.r)[0];
    if (!best || best.r < 14) continue;
    taken.push(best.b);
    svg.append(
      svgEl('rect', {
        x: best.b[0],
        y: best.b[1],
        width: bw,
        height: bh,
        rx: 3 * u,
        class: 'plate'
      }),
      svgEl('text', { x: best.x, y: best.y + fs * 0.36, class: 'pct', 'font-size': fs }, t)
    );
  }
  for (const { c, x, y } of cities) {
    const fs = 12.5 * u;
    const cw = wide(c, fs, 600) + 4 * u;
    const at = [
      [x + 5 * u, y - 8 * u, x + 5 * u + cw, y + 8 * u],
      [x - 5 * u - cw, y - 8 * u, x - 5 * u, y + 8 * u]
    ].find(q => fits(q) && !hits(q));
    if (!at) continue;
    taken.push(at);
    svg.append(
      svgEl('circle', { cx: x, cy: y, r: 2.8 * u, class: 'dot' }),
      svgEl(
        'text',
        {
          x: at[0] + 2 * u,
          y: y + fs * 0.35,
          class: 'city',
          'font-size': fs,
          'stroke-width': 3 * u
        },
        c
      )
    );
  }
  svg.append(
    svgEl('circle', { cx, cy, r: 6.5 * u, class: 'pin', 'stroke-width': 2.5 * u }),
    svgEl('rect', { x: me[0], y: me[1], width: w, height: h, rx: 3 * u, class: 'plate mine' }),
    svgEl(
      'text',
      { x: me[0] + 7 * u, y: me[1] + h / 2 + s * 0.35, class: 'me', 'font-size': s },
      name
    )
  );
  return svg;
}

/* The colors on a map, lowest to highest, with the town's own step boxed. */
function steps(k, fs, n) {
  const all =
    k === 'cat'
      ? [[0, 'No Risk', ''], ...COLORS.slice(1).map((c, i) => [i + 1, String(i + 1), c])]
      : [
          [0, 'No Risk', ''],
          ...[
            ...new Map(fs.filter(pctOf).map(f => [pctOf(f), color(f.properties.fill, '#c5a392')]))
          ]
            .sort((a, b) => a[0] - b[0])
            .map(([p, c]) => [p, `${p}%`, c])
        ];
  const box = el(
    'ol',
    { className: `steps ${k}`, ariaLabel: 'Colors on this map' },
    ...all.map(([p, t, c]) => {
      const li = el('li', {
        textContent: t,
        className: `${p === n ? 'here' : ''}${c ? ' on' : ''}`
      });
      if (c) {
        li.style.background = c;
      }
      return li;
    })
  );
  return box;
}

/* MY TOWN: THE STORM RISK SECTION
   Puts the days, the chart, the maps and the words together on the page.
   Uses: shared/settings.js (LEVELS, COLORS), shared/helpers.js ($, el, milesText), shared/geometry.js (cover,
     edgeFrom), shared/time.js (formatDate, clock, dayKey, dateOf, timeFromSpc, dayName), shared/live-data.js
     (live), shared/places.js (place), shared/search.js (shortName), warning-cards.js (fold), risk-data.js (KINDS,
     DAYS, SAYS, WORDS, HOUR, FRESH and more), risk-map.js (color, stormMap, steps), answer.js (riskFor),
     live-map.js (drawRisk, showThreat). */

'use strict';

/* ---------- Saying it in words ---------- */

/* Says where the town sits on a threat map, or how far the closest area is. */
function sitsWhere(p, fs, t, k) {
  const word = KINDS[k].area;
  const areas = fs.filter(f => pctOf(f));
  const more = areas.filter(f => pctOf(f) > t.pct);
  if (!areas.length) return `There's no ${word} area anywhere in the country on this map.`;
  const here = t.pct
    ? `${t.part ? `Part of ${p.mid}` : p.name} is in the ${t.pct}% area.`
    : `${p.name} is outside the ${word} areas on this map.`;
  if (!more.length) return `${here} That's the highest on this map.`;
  const e = more
    .map(f => ({ n: pctOf(f), ...edgeFrom(p.c, f.geometry) }))
    .sort((a, b) => a.d - b.d || a.n - b.n)[0];
  if (e.d > 250) return here;
  return `${here} ${t.pct ? 'A higher area' : 'The closest'}, ${e.n}%, ${
    e.d < 3 ? `is right next to it, to the ${e.way}` : `is about ${milesText(e.d)} ${e.way}`
  }.`;
}

/* The same sentence for the risk map, with the level's name instead of a percentage. */
function sitsLevel(p, fs, r) {
  const n = r?.n || 0;
  const own = n && fs.find(f => LEVELS[f.properties.LABEL][0] === n);
  const more = fs.filter(f => LEVELS[f.properties.LABEL][0] > n);
  if (!fs.length) return "There's no severe risk area anywhere in the country on this map.";
  const here = n
    ? `${own && cover(p, own.geometry) === 1 ? `Part of ${p.mid}` : p.name} is in the ${
        r.name
      } area.`
    : `${p.name} is outside the severe risk areas on this map.`;
  if (!more.length) return `${here} That's the highest on this map.`;
  const e = more
    .map(f => ({ n: LEVELS[f.properties.LABEL], ...edgeFrom(p.c, f.geometry) }))
    .sort((a, b) => a.d - b.d || a.n[0] - b.n[0])[0];
  if (e.d > 250) return here;
  return `${here} ${n ? 'A higher area' : 'The closest'}, ${e.n[1]}, ${
    e.d < 3 ? `is right next to it, to the ${e.way}` : `is about ${milesText(e.d)} ${e.way}`
  }.`;
}

/* What the number or level means for this town. Levels are explained in the Storm Prediction Center's own words. */
function means(p, k, x, r) {
  const b = el('b', { textContent: 'What this means: ' });
  if (k === 'cat')
    return r ? el('p', { className: 'means' }, b, el('q', { textContent: SAYS[r.n] })) : '';
  const { what, area } = KINDS[k];
  if (!x.n)
    return el(
      'p',
      { className: 'means' },
      b,
      `No Risk. The Storm Prediction Center hasn't drawn a ${area} risk area for ${p.mid} that day.`
    );
  return el(
    'p',
    { className: 'means' },
    b,
    `Within 25 miles of ${x.t.part ? `that part of ${p.mid}` : p.mid}, there is a ${
      x.n
    }% chance of ${what}.`
  );
}

/* ---------- One day ---------- */

/* An outlook day runs 12Z to 12Z (6 AM to 6 AM, 7 to 7 in summer). Around midnight the three maps don't all roll over together,
   so each tab looks for the map that really covers its day (j) and never assumes map 2 is tomorrow. */
function dayInfo(i) {
  const next = new Date();
  next.setUTCHours(12, 0, 0, 0);
  if (next <= new Date()) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const ends = [0, 1, 2].map(j => {
    const t = about(live.risk[j]);
    return t && Date.now() - live.riskAt[j] < FRESH ? +timeFromSpc(t.EXPIRE) : 0;
  });
  const first = ends[0] > Date.now() ? ends[0] : +next;
  const to = new Date(first + i * 24 * HOUR);
  const j = ends.indexOf(+to);
  const noon = new Date(to - 18 * HOUR);
  const t = j < 0 ? null : about(live.risk[j]);
  const night = !i && noon < new Date() && dayKey(noon) !== dayKey(new Date());
  const name = night ? 'Tonight' : dayName(noon);
  const date = night ? `until ${formatDate(to, { hour: 'numeric' })}` : dateOf(noon, 'short');
  return {
    j,
    t,
    to,
    from: new Date(to - 24 * HOUR),
    name,
    date,
    dated: night ? name : `${name}, ${date}`,
    r: t && place && riskFor(place, live.risk[j])
  };
}

/* One kind of map for one day: its areas (fs), and the town's number on it (n). A null fs means it can't be checked. */
function readMap(d, k) {
  if (k === 'cat')
    return { fs: live.risk[d.j].filter(f => LEVELS[f.properties.LABEL]), n: d.r?.n || 0, big: 0 };
  const t = threatFor(place, d.j, k);
  return { fs: t && areasOf(d.j, k), n: t?.pct || 0, big: t?.big || 0, t };
}

/* "7 AM Friday, December 25" */
const untilWord = x =>
  `${formatDate(x, { hour: 'numeric' })} ${formatDate(x, { weekday: 'long' })}, ${dateOf(x)}`;

/* ---------- The chart and the cards ---------- */

/* The name of each kind of map. */
const NAME = {
  cat: 'Storm risk',
  torn: 'Tornado',
  wind: 'Wind',
  hail: 'Hail',
  prob: 'Any severe weather'
};

/* Is the screen narrow? Then fewer things sit side by side. */
const phone = matchMedia('(max-width: 999px)');

/* What the section last showed, so it's only drawn again when something changed. */
let drawn = '';

/* Someone tapped a day. */
function pickDay(i) {
  day = i;
  renderStorms();
  drawRisk();
}

/* The town's number, for the chart and above each map. */
function number(k, d, x) {
  const words = t => el('strong', { className: 'words', textContent: t });
  if (!d.t || !x.fs)
    return words((k === 'cat' ? live.riskTried : live.threatTried) ? "Can't check" : 'Checking…');
  if (k === 'cat')
    return x.n
      ? el(
          'strong',
          { className: 'level' },
          el('b', { textContent: d.r.name }),
          ' ',
          el('small', { textContent: `${x.n} of 5` })
        )
      : words(d.r ? 'Thunder\u00adstorm area' : 'No Risk');
  return x.n ? el('strong', { textContent: `${x.n}%` }) : words('No Risk');
}

/* The color for one square of the chart. */
const paint = (k, x) => {
  const f = x.n && k !== 'cat' && x.fs.find(f => pctOf(f) === x.n);
  return !x.n ? '' : k === 'cat' ? COLORS[x.n] : color(f.properties.fill, '#c5a392');
};

/* Every day across the top, every threat down the side. Day 3 has one number for all three threats. */
function chart(days) {
  const head = days.map((d, i) => {
    const b = el(
      'button',
      {
        type: 'button',
        onclick: () => {
          pickDay(i);
          $('chart').querySelectorAll('thead button')[i].focus();
        }
      },
      d.name,
      el('small', { textContent: d.date })
    );
    b.setAttribute('aria-pressed', i === day);
    return el('th', { scope: 'col' }, b);
  });
  const cell = (d, i, k) => {
    const x = d.t ? readMap(d, k) : {};
    const c = x.fs ? paint(k, x) : '';
    const td = el(
      'td',
      { className: `${i === day ? 'on' : ''}${c ? ' lit' : ''}` },
      k === 'prob' ? el('small', { className: 'any', textContent: NAME.prob }) : '',
      number(k, d, x)
    );
    if (c) {
      td.style.background = c;
    }
    return td;
  };
  const rows = ['cat', 'torn', 'wind', 'hail'].map((k, r) =>
    el(
      'tr',
      {},
      el('th', { scope: 'row', textContent: NAME[k] }),
      ...days.flatMap((d, i) => {
        const one = d.t && r && DAYS[d.j].includes('prob');
        if (one && r > 1) return [];
        const td = cell(d, i, one ? 'prob' : k);
        if (one) {
          td.rowSpan = 3;
        }
        return [td];
      })
    )
  );
  return el(
    'table',
    {},
    el('caption', { className: 'sr', textContent: 'Storm risk and threats by day' }),
    el('thead', {}, el('tr', {}, el('td'), ...head)),
    el('tbody', {}, ...rows)
  );
}

/* One map with its words underneath. */
function card(k, d, title = KINDS[k]?.name) {
  const x = readMap(d, k);
  const says = !x.fs
    ? ''
    : k === 'cat'
    ? sitsLevel(place, x.fs, d.r)
    : sitsWhere(place, x.fs, x.t, k);
  const note =
    k === 'cat'
      ? ''
      : [
          k === 'prob' ? "This far out, there's one map for everything." : '',
          x.big ? `Striped: intensity level ${x.big} of ${KINDS[k].top}.` : ''
        ]
          .filter(Boolean)
          .join(' ');
  const map =
    x.fs && states
      ? el(
          'button',
          {
            type: 'button',
            className: 'big',
            title: 'Show this on the live map',
            onclick: () => showThreat(k)
          },
          stormMap(place, k, x.fs, d.r, says, d.j)
        )
      : '';
  return el(
    'article',
    { className: 'card' },
    el('header', {}, el('h3', { textContent: title }), number(k, d, x)),
    map,
    x.fs ? steps(k, x.fs, x.n) : '',
    says ? el('p', { textContent: says }) : '',
    x.fs ? means(place, k, x, d.r) : '',
    note ? el('p', { className: 'fine', textContent: note }) : ''
  );
}

/* Builds the whole section. */
function renderStorms() {
  const days = [0, 1, 2].map(dayInfo);
  const d = days[day];
  const kinds = d.t ? DAYS[d.j] : [];
  const late = !!d.t && !day && timeFromSpc(d.t.VALID) > new Date();
  const said = d.t ? summaryFor(d.j) : '';
  /* The maps are a lot to draw, so only draw again when something on them changed, not every minute. */
  const now = JSON.stringify([
    place.name,
    place.c,
    !!place.shape,
    day,
    !!states,
    live.riskTried,
    live.threatTried,
    days.map(x => [
      x.j,
      x.name,
      x.t?.ISSUE,
      x.r && x.r.n,
      x.t && DAYS[x.j].map(k => areasOf(x.j, k) && about(live.threat[x.j][k]).ISSUE)
    ]),
    said,
    late,
    dayKey(new Date())
  ]);
  if (now === drawn) return;
  drawn = '';
  $('chart').replaceChildren(chart(days));
  $('none').hidden = !/No Risk/.test($('chart').textContent);
  $('later').hidden = !late;
  $('later').textContent = late
    ? `This outlook starts at ${clock(
        timeFromSpc(d.t.VALID)
      )}. Before then, go by the watches and warnings above.`
    : '';
  $('maps-day').replaceChildren(
    `${d.name}'s storm risk`,
    el('small', {
      textContent: `${formatDate(new Date(d.to - 18 * HOUR), { weekday: 'long' })}, ${dateOf(
        new Date(d.to - 18 * HOUR)
      )}`
    })
  );
  /* One map, since four at once confused people. The rest are a tap away. Every quote here is the Storm Prediction Center's own words. */
  const striped = kinds.some(k => areasOf(d.j, k)?.some(bigOf));
  $('maps').replaceChildren(
    ...(d.t
      ? [
          card('cat', d, place.town ? shortName(place.name) : 'Your spot'),
          fold(
            'others',
            kinds.length > 1 ? 'See the tornado, wind and hail maps' : 'See the severe weather map',
            false,
            el(
              'div',
              { className: 'others' },
              ...kinds.map(k => card(k, d)),
              striped
                ? el('p', {
                    className: 'fine',
                    textContent:
                      'Stripes mark their intensity levels, which show "increasing intensity of significant severe hazards, should severe hazards occur."'
                  })
                : ''
            )
          )
        ]
      : [
          el('p', {
            textContent: live.riskTried
              ? "The storm outlook for this day can't be checked right now."
              : 'Checking the storm outlook…'
          })
        ])
  );
  $('more').replaceChildren(
    ...(d.t
      ? [
          el('p', {
            className: 'fine',
            textContent:
              "The levels and percentages are the Storm Prediction Center's. Flooding isn't included in them."
          }),
          fold(
            'said',
            "Read the forecaster's summary",
            false,
            said
              ? el(
                  'p',
                  {},
                  el('b', { textContent: `${d.name}'s forecast, for the whole country` }),
                  el('q', { textContent: said })
                )
              : '',
            el(
              'p',
              {},
              el('a', {
                href: WORDS(d.j + 1),
                textContent: 'Full outlook at the Storm Prediction Center'
              })
            )
          ),
          el('p', {
            className: 'fine',
            textContent: `Storm Prediction Center outlook for ${
              day || late
                ? `${untilWord(d.from)} to ${untilWord(d.to)}`
                : `now until ${untilWord(d.to)}`
            }. Updated ${clock(timeFromSpc(d.t.ISSUE))}${
              dayKey(timeFromSpc(d.t.ISSUE)) === dayKey(new Date())
                ? ''
                : ` ${formatDate(timeFromSpc(d.t.ISSUE), { weekday: 'long' })}, ${dateOf(
                    timeFromSpc(d.t.ISSUE)
                  )}`
            }, Central time.`
          })
        ]
      : [])
  );
  drawn = now;
}

/* MY TOWN: THE ANSWER
   The big headline and everything around it. This is the most important file on the site.
   Rule: an old "No warnings" must never stay on the screen. If we can't check, we say we can't check.
   Uses: shared/settings.js (STALE, LEVELS, COLORS), shared/helpers.js ($, el, milesText, list), shared/geometry.js
     (cover), shared/time.js (clock, until), shared/live-data.js (live, endOf, alertsFor, urgent), shared/places.js
     (place, countyName), shared/search.js (shortName), warning-details.js (strong, stormSpot, facts, watchNo,
     loadWatch), warnings-nearby.js (closeBy, covers), warning-cards.js (keyOf, fold, inside, gistOf), forecast.js
     (renderForecast), statewide.js (landing), risk-section.js (dayInfo, drawn, renderStorms), live-map.js (EVENTS). */

'use strict';

/* ---------- Putting the page together ---------- */

/* If anything goes wrong while checking, say so. An old "no warnings" must never stay on screen. */
function render() {
  if (!place) return landing();
  try {
    renderStatus();
  } catch (e) {
    console.error('Check failed', e);
    $('alerts').replaceChildren();
    $('facts').replaceChildren();
    $('tag').textContent = $('also').textContent = '';
    cantCheck();
  }
  try {
    renderToday();
    renderStorms();
    $('m').hidden = $('chart').hidden = false;
    $('storms-off').hidden = true;
  } catch (e) {
    console.error('Storms failed', e);
    drawn = '';
    $('today').replaceChildren();
    $('m').hidden = $('chart').hidden = $('later').hidden = true;
    $('storms-off').hidden = false;
  }
  renderForecast();
  /* During a warning the live map comes right after it, before any other alerts and the outlook. */
  const warned = $('status').className === 'warning';
  const spot = $(warned ? 'live' : 'facts');
  $('answer').classList.toggle('warned', warned);
  if (spot.nextElementSibling !== $('alerts')) {
    spot.after($('alerts'));
  }
  $('answer').classList.toggle('unsure', $('status').className === 'unknown');
}

/* ---------- The big answer ---------- */

/* Fills in the headline, the advice and the "checked at" line for the chosen town. */
function renderStatus() {
  $('practice').hidden = !place.town || urgent();
  const status = $('status');
  const fresh = live.alertsAt && Date.now() - live.alertsAt < STALE;
  if (!live.tried) {
    status.className = '';
    put('headline', `Checking ${place.mid}…`);
    put('advice', '');
    put('also', '');
    put('updated', '');
    put('tag', '');
    $('facts').replaceChildren();
    $('alerts').replaceChildren();
    return;
  }
  if (!fresh) {
    put('also', '');
    $('facts').replaceChildren();
    $('alerts').replaceChildren();
    put('tag', '');
    cantCheck();
    return;
  }
  const found = alertsFor(place);
  const top = found[0];
  const warn = top && / Warning$/.test(top.a.properties.event);
  const near = closeBy(place, found);
  for (const { a } of found) {
    if (watchNo(a)) {
      loadWatch(watchNo(a));
    }
  }
  if (warn) {
    const e = top.a.properties.event;
    status.className = 'warning';
    put('tag', strong(top.a));
    put('headline', `${e} for ${top.part ? `part of ${top.part}` : place.mid}`);
    put(
      'advice',
      `${
        facts(place, top.a).told || 'Check the details from the National Weather Service.'
      } In effect until ${until(endOf(top.a))}.`
    );
    put('also', alsoHere(found.map(x => x.a.properties.event)));
  } else {
    status.className = '';
    put('tag', '');
    put('also', '');
    put(
      'headline',
      `No warnings for ${place.town ? shortName(place.name) : 'your spot'} right now`
    );
    const watch = found.some(x => / Watch$/.test(x.a.properties.event));
    const but = [
      near.length && `${near.length > 1 ? 'warnings' : 'a warning'} close by`,
      watch && 'a watch for here'
    ].filter(Boolean);
    put('advice', but.length ? `But there ${near.length > 1 ? 'are' : 'is'} ${list(but)}.` : '');
  }
  put('updated', checked(true));
  swap(
    'facts',
    warn
      ? [
          fold(
            `${keyOf(top.a)} top`,
            'More about this warning',
            false,
            ...inside(place, top.a, 'top')
          )
        ]
      : []
  );
  /* The rest fold up: your other warnings, then warnings close by, then watches and advisories. */
  const kind = e => (/ Warning$/.test(e) ? 'warning' : / Watch$/.test(e) ? 'watch' : '');
  const bar = (cls, a, title, when, line, ...more) =>
    el(
      'li',
      { className: cls },
      fold(
        keyOf(a),
        [
          el('span', {}, el('b', {}, swatch(a.properties.event), title), when),
          line ? el('span', { className: 'fine', textContent: line }) : ''
        ],
        false,
        ...more,
        ...inside(place, a, cls === 'near' ? 'near' : '')
      )
    );
  const rest = found.slice(warn ? 1 : 0).map(({ a, part }) => {
    const e = a.properties.event;
    const tag = strong(a);
    return {
      cls: kind(e),
      li: bar(
        kind(e),
        a,
        tag ? `${e}: ${tag}` : e,
        `Until ${until(endOf(a))}${part ? `, for part of ${part}` : ''}`,
        gistOf(place, a)
      )
    };
  });
  const by = near.slice(0, 3).map(({ a, d, way, co }) => {
    const e = a.properties.event;
    const tag = strong(a);
    const more = [covers(a), stormSpot(place, a)].filter(Boolean).join(' ');
    return bar(
      'near',
      a,
      `${e} close by${tag ? `: ${tag}` : ''}`,
      d < 3 ? `Right next to ${place.mid}, to the ${way}` : `About ${milesText(d)} ${way}`,
      `${
        co.length ? `It's in ${list(co.map(countyName))} County too, but ${place.mid}` : place.name
      } is outside the warned area right now.`,
      more ? el('p', { textContent: more }) : ''
    );
  });
  if (near.length > 3) {
    by.push(
      el('li', {
        className: 'near',
        textContent: `${near.length - 3} more ${
          near.length > 4 ? 'warnings' : 'warning'
        } close by. See the live map.`
      })
    );
  }
  swap('alerts', [
    ...rest.filter(x => x.cls === 'warning').map(x => x.li),
    ...by,
    ...rest.filter(x => x.cls !== 'warning').map(x => x.li)
  ]);
}

/* Used when the warnings couldn't be downloaded. */
function cantCheck() {
  $('status').className = 'unknown';
  $('headline').textContent = "Warnings can't be checked right now";
  $('advice').replaceChildren(...notClear());
  $('updated').textContent = checked(false);
}

/* The words that go with it, so nobody thinks silence means safe. */
const notClear = () => [
  "This does not mean you're in the clear. Check ",
  el('a', { href: 'https://www.weather.gov/', textContent: 'weather.gov' }),
  ', local TV or a weather radio.'
];

/* The small line that says when we last checked. */
const checked = fresh =>
  fresh
    ? `Checked at ${clock(live.alertsAt)}. Rechecks every minute.`
    : live.alertsAt
    ? `Last checked at ${clock(live.alertsAt)}. Trying again every minute.`
    : 'Trying again every minute.';

/* Names every other warning and watch in the red box, since on a phone the list of them is below the map. */
function alsoHere([first, ...rest]) {
  const names = [...new Set(rest.filter(e => / (Warning|Watch)$/.test(e)))].map(e => {
    const n = rest.filter(x => x === e).length;
    return e === first
      ? n > 1
        ? `${n} more ${e}s`
        : `another ${e}`
      : n > 1
      ? `${n} ${e}${/ch$/.test(e) ? 'es' : 's'}`
      : e;
  });
  return names.length ? `Also in effect here: ${list(names)}.` : '';
}

/* ---------- Storm risk, in one line ---------- */

/* The storm risk in one line under the headline, so "No warnings right now" is never the only thing on a phone's first screen.
   A later day gets a line too when its risk is higher than today's. During a warning it stays out of the red box: a low number there
   reads like good news, and it says nothing about flooding. The chart still has it. */
function renderToday() {
  if ($('status').className === 'warning') return swap('today', []);
  const days = [0, 1, 2].map(dayInfo);
  const n = i => days[i].r?.n || 0;
  const later = n(2) > n(1) ? 2 : 1;
  const line = i => {
    const d = days[i];
    const risk = !d.t
      ? live.riskTried
        ? "Storm outlook can't be checked right now"
        : 'Checking the storm outlook…'
      : !d.r
      ? 'No severe storm risk in the outlook'
      : d.r.n
      ? `${d.r.name} risk, level\u00a0${d.r.n}\u00a0of\u00a05`
      : 'General thunderstorm area, not a severe risk area';
    const i5 = el('i', { textContent: n(i) || '\u2013', className: n(i) ? 'on' : '' });
    i5.setAttribute('aria-hidden', 'true');
    if (n(i)) {
      i5.style.background = COLORS[n(i)];
    }
    return el('p', {}, i5, el('span', {}, el('b', { textContent: `${d.dated}: ` }), risk));
  };
  swap('today', [line(0), ...(n(later) > n(0) ? [line(later)] : [])]);
}

/* The highest storm risk level that touches this town. */
function riskFor(p, features) {
  let best = null;
  for (const f of features) {
    const l = f.properties.LABEL;
    const n = l === 'TSTM' ? 0 : LEVELS[l]?.[0];
    if (n === undefined || (best && best.n >= n)) continue;
    if (cover(p, f.geometry)) {
      best = { n, name: n ? LEVELS[l][1] : '' };
    }
  }
  return best;
}

/* ---------- Small helpers ---------- */

/* A square in the warning's color on the live map, so it's clear which shape is which. */
const swatch = e => {
  if (!EVENTS[e]) return '';
  const i = el('i');
  i.style.background = EVENTS[e];
  return i;
};

/* Only touch the page when something changed, so the minute-by-minute check never moves what someone is reading. */
function swap(id, kids) {
  const next = el('div', {}, ...kids);
  if (next.innerHTML !== $(id).innerHTML) {
    $(id).replaceChildren(...next.childNodes);
  }
}

/* Changes the words in something on the page, but only if they're different. */
const put = (id, text) => {
  if ($(id).textContent !== text) {
    $(id).textContent = text;
  }
};

/* MY TOWN: CHOOSING A PLACE
   What happens after someone picks a town, taps the map or uses their location.
   Uses: shared/settings.js (PATHS, CITIES), shared/helpers.js ($, el, milesText, list), shared/geometry.js
     (inPolys, miles, heading), shared/places.js (counties, place, asPlace, outline, countyName, countyWord and
     more), shared/search.js (shortName, nameIn), shared/map.js (map), forecast.js (refreshForecast), risk-data.js
     (day), answer.js (render), live-map.js (drawAlerts, picked, drawRisk, showPlace). */

'use strict';

/* Fills in the "Where you are" part. */
function describe(p) {
  const names = p.co.map(countyName);
  const c = CITIES.map(x => ({ n: x[0], p: [x[1], x[2]], d: miles([x[1], x[2]], p.c) })).sort(
    (a, b) => a.d - b.d
  )[0];
  $('where').replaceChildren(
    p.town ? `${p.name} is in ` : "You're in ",
    el('b', { textContent: countyWord(names) }),
    p.town ? '.' : `, about ${milesText(c.d)} ${heading(c.p, p.c)} of ${c.n}.`
  );
  $('remember').textContent = p.tips?.line || '';
  /* The three closest big cities, like a mileage sign. */
  $('far').replaceChildren(
    ...CITIES.map(x => ({ n: x[0], p: [x[1], x[2]], d: miles([x[1], x[2]], p.c) }))
      .filter(x => x.n !== p.name && x.d > 3)
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(x =>
        el(
          'li',
          {},
          el('span', { textContent: x.n }),
          el('span', { textContent: `${milesText(x.d)} ${heading(p.c, x.p)}` })
        )
      )
  );
  const w = counties.byId[p.co[0]].properties.w;
  $('west').replaceChildren(
    el('q', { textContent: PATHS.said }),
    ' (',
    el('a', { href: PATHS.url, textContent: 'Storm Prediction Center' }),
    `) On a TV map, ${
      w.length ? `${list(w)} ${w.length > 1 ? 'counties are' : 'County is'}` : 'Mississippi is'
    } to your west or southwest.`
  );
}

/* Counts every pick. If someone picks a second town while the first is still loading, the first one sees the number has changed and stops. */
let pick = 0;

/* Shows a place. Everything on the page that depends on the town is updated from here. */
async function choose(p, move = true) {
  const mine = ++pick;
  if (p.town) {
    if (!(await outline(p))) {
      $(
        'note'
      ).textContent = `The outline for ${p.name} didn't load, so only its center is being checked.`;
    }
    if (mine !== pick) return;
  }
  place = p;
  /* The county is on the next line, so the two Mount Olives don't need it in their name here. */
  const plain = p.town ? shortName(p.name) : 'this spot';
  $('h-town').textContent = `${plain}?`;
  $('h-county').textContent = countyWord(p.co.map(countyName));
  $('q').placeholder = p.town ? 'your city' : 'this spot';
  nameIn(p.town ? p.name : '');
  $('intro').hidden = true;
  $('all').hidden = false;
  $('answer').classList.remove('none');
  $('copy').hidden = !p.town;
  remember(p.town ? p.s : null);
  history.replaceState(null, '', p.town ? `?town=${p.s}` : location.pathname);
  document.title = p.town
    ? `What about ${p.name}? Alabama weather by town`
    : 'What about my town? Alabama weather by town';
  day = 0;
  picked = null;
  describe(p);
  refreshForecast();
  render();
  map?.resize();
  drawAlerts();
  drawRisk();
  showPlace(move);
}

/* A town from the list. */
function chooseTown(t) {
  $('note').textContent = '';
  return choose(asPlace(t));
}

/* Any spot in Alabama, from a tap or from their location. */
function chooseSpot(c, move) {
  const f = countyAt(c);
  if (!f) {
    $('note').textContent = 'That spot is outside Alabama. This site only covers Alabama.';
    return;
  }
  $('note').textContent = '';
  const z = f.properties.z;
  const inside = z.length > 1 ? z.filter(id => inPolys(c, counties.zones[id])) : z;
  choose(
    {
      town: false,
      name: 'This spot',
      mid: 'this spot',
      c,
      co: [f.properties.id],
      z: inside.length ? inside : z
    },
    move
  );
}

$('gps').onclick = () => {
  if (!navigator.geolocation) {
    $('note').textContent = "This browser can't share your location. Type your town instead.";
    return;
  }
  $('note').textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(
    g => chooseSpot([g.coords.longitude, g.coords.latitude], true),
    () => {
      $('note').textContent =
        "Your location isn't available. Type your town, or tap your spot on the map.";
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
  );
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(new URL(`town/${place.s}/`, location.href).href);
    $('copy').textContent = 'Link copied';
  } catch {
    $('copy').textContent = 'Copy it from the address bar';
  }
  setTimeout(() => {
    $('copy').textContent = 'Copy link';
  }, 2500);
};

/* MY TOWN: THE LIVE MAP
   The big map near the bottom of the page, with the menu above it and the color key below it.
   Uses: shared/settings.js (STALE, LEVELS, COLORS), shared/helpers.js ($, el), shared/geometry.js (polysOf),
     shared/live-data.js (live, current, codes, alertsFor), shared/places.js (counties, place, whereIn),
     shared/map.js (map, ready, empty, still, wear, frame and more), warnings-nearby.js (everywhere),
     warning-cards.js (keyOf), risk-data.js (KINDS, DAYS, day, pctOf, bigOf, areasOf), risk-map.js (VIEW, color),
     risk-section.js (dayInfo, phone). */

'use strict';

/* ---------- Layers ---------- */

/* The names of our four layers, bottom to top. */
const mine = ['risk', 'warn', 'county', 'town'];

/* Puts our layers on the street map. It can only run once the map and the counties are both ready. */
function addLayers() {
  if (!ready || !counties || map.getSource('county')) return;
  const label = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
  for (const s of mine) {
    map.addSource(s, { type: 'geojson', data: s === 'county' ? counties : empty });
  }
  map.addSource('names', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: counties.features.map(f => ({
        type: 'Feature',
        properties: { name: f.properties.name },
        geometry: { type: 'Point', coordinates: f.properties.c }
      }))
    }
  });
  const add = l => map.addLayer(wear(l), label);
  /* Alabama is a little lighter than the states around it, under the water and the streets. */
  map.addLayer(
    wear({ id: 'alabama', type: 'fill', source: 'county', paint: { 'fill-color': '--m-al' } }),
    'water'
  );
  const dots = new Uint8Array(12 * 12 * 4);
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 12; x++) {
      if ((x + y) % 12 < 2) {
        dots.set([21, 24, 30, 150], (y * 12 + x) * 4);
      }
    }
  }
  map.addImage('stripes', { width: 12, height: 12, data: dots });
  add({
    id: 'risk-fill',
    type: 'fill',
    source: 'risk',
    filter: ['!', ['>', ['get', 'big'], 0]],
    layout: { visibility: 'none', 'fill-sort-key': ['get', 'n'] },
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.5 }
  });
  add({
    id: 'risk-big',
    type: 'fill',
    source: 'risk',
    filter: ['>', ['get', 'big'], 0],
    layout: { visibility: 'none' },
    paint: { 'fill-pattern': 'stripes' }
  });
  add({
    id: 'risk-line',
    type: 'line',
    source: 'risk',
    filter: ['!', ['>', ['get', 'big'], 0]],
    layout: { visibility: 'none' },
    paint: { 'line-color': ['get', 'line'], 'line-width': 2 }
  });
  add({
    id: 'county-on',
    type: 'fill',
    source: 'county',
    filter: ['in', ['get', 'id'], ['literal', []]],
    paint: {
      'fill-color': '--m-here',
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.17, 12, 0.04]
    }
  });
  add({
    id: 'county-line',
    type: 'line',
    source: 'county',
    paint: {
      'line-color': '--m-line',
      'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 12, 2],
      'line-opacity': 0.85
    }
  });
  add({
    id: 'town-line',
    type: 'line',
    source: 'town',
    paint: { 'line-color': '--act', 'line-width': 2.5 }
  });
  add({
    id: 'warn-fill',
    type: 'fill',
    source: 'warn',
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'fill'] }
  });
  add({
    id: 'warn-line',
    type: 'line',
    source: 'warn',
    filter: ['get', 'drawn'],
    paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'wide'] }
  });
  map.addLayer(
    wear({
      id: 'county-name',
      type: 'symbol',
      source: 'names',
      minzoom: 6.4,
      maxzoom: 11,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 6.4, 11, 9, 16]
      },
      paint: { 'text-color': '--m-ink', 'text-halo-color': '--m-halo', 'text-halo-width': 1.6 }
    })
  );
  map.on('moveend', () => {
    if ($('show').value === 'warn') {
      key();
    }
  });
  drawAlerts();
  drawRisk();
  showPlace(true);
  toggle();
}

/* ---------- Warnings on the map ---------- */

/* The color of each warning and watch on the map. */
const EVENTS = {
  'Tornado Warning': '#ff3b41',
  'Extreme Wind Warning': '#d9642b',
  'Severe Thunderstorm Warning': '#ffa31a',
  'Flash Flood Warning': '#2fcf6a',
  'Tornado Watch': '#ffe14d',
  'Severe Thunderstorm Watch': '#ff9fd0',
  'Flood Warning': '#3fd6d6'
};

/* Draws the warnings that are out right now. */
function drawAlerts() {
  if (!map?.getSource('warn')) return;
  const fs = [];
  const all = live.alertsAt && Date.now() - live.alertsAt < STALE ? everywhere() : [];
  const one = picked && all.some(a => keyOf(a) === picked);
  /* River flood warnings can cover the state for days, so the map only draws the ones for this place. */
  const mine = place ? alertsFor(place).map(x => x.a) : [];
  for (const a of all) {
    const pick = one && keyOf(a) === picked;
    const fill = one ? (pick ? 0.4 : 0.08) : a.geometry ? 0.25 : 0.3;
    const wide = pick ? 6 : one ? 1.5 : 3.5;
    const color = EVENTS[a.properties.event];
    if (!color || (a.properties.event === 'Flood Warning' && !mine.includes(a))) continue;
    if (a.geometry) {
      fs.push({
        type: 'Feature',
        properties: { color, fill, wide, pick, drawn: true },
        geometry: a.geometry
      });
    } else {
      for (const u of codes(a)) {
        if (counties.byId[u]) {
          fs.push({
            type: 'Feature',
            properties: { color, fill, wide, pick, drawn: false },
            geometry: counties.byId[u].geometry
          });
        }
      }
    }
  }
  /* The most urgent is drawn last, so nothing covers it. */
  const kinds = Object.keys(EVENTS).map(e => EVENTS[e]);
  const low = f => -kinds.indexOf(f.properties.color);
  fs.sort(
    (x, y) =>
      x.properties.pick - y.properties.pick ||
      x.properties.drawn - y.properties.drawn ||
      low(x) - low(y)
  );
  shown = Object.keys(EVENTS)
    .map(e => [
      e,
      all.filter(a => a.properties.event === e && (e !== 'Flood Warning' || mine.includes(a)))
    ])
    .filter(x => x[1].length);
  map.getSource('warn').setData({ type: 'FeatureCollection', features: fs });
  key();
}

/* The key only lists what's on the part of the map that's showing, and says where each one is. */
const onMap = a =>
  a.geometry
    ? inView(a.geometry)
    : codes(a).some(u => counties.byId[u] && inView(counties.byId[u].geometry));

/* ---------- What the map shows ---------- */

/* The warnings drawn on the map. */
let shown = [];

/* The one warning opened with "Show it on the map", or null. */
let picked = null;

/* What the big map shows: warn, none, cat (the risk level) or one threat. Outlook maps follow the day picked in the storm maps. */
let want = 'warn';

/* Is the map showing a storm outlook, not warnings? */
const onOutlook = () => !['warn', 'none'].includes($('show').value);

/* Fills the menu above the map. Day 3 has fewer choices. */
function menu() {
  const kinds = DAYS[Math.max(0, dayInfo(day).j)];
  const has = k => rows.some(r => r[0] === k);
  const rows = [
    ['warn', 'Storm warnings'],
    ['cat', 'Storm risk, 1 to 5'],
    ...kinds.map(k => [k, `${KINDS[k].name} chance`]),
    ['none', 'Just the map']
  ];
  $('show').replaceChildren(
    ...rows.map(([value, textContent]) => el('option', { value, textContent }))
  );
  $('show').value = has(want) ? want : has('prob') ? 'prob' : 'cat';
}

/* The areas to draw, or null when they can't be checked. */
function outlookAreas() {
  const k = $('show').value;
  const d = dayInfo(day);
  const fs = !d.t ? null : k === 'cat' ? live.risk[d.j] : areasOf(d.j, k);
  return (
    fs &&
    fs
      .filter(f => (k === 'cat' ? LEVELS[f.properties.LABEL] : pctOf(f) || bigOf(f)))
      .map(f => {
        const l = LEVELS[f.properties.LABEL];
        const big = bigOf(f);
        return {
          type: 'Feature',
          properties: {
            big,
            n: l ? l[0] : pctOf(f),
            color: l ? COLORS[l[0]] : color(f.properties.fill, '#c5a392'),
            line: l ? '#4b5a75' : color(f.properties.stroke, '#8b4726')
          },
          geometry: f.geometry
        };
      })
  );
}

/* Draws the storm outlook that was picked. */
function drawRisk() {
  menu();
  if (map?.getSource('risk')) {
    map
      .getSource('risk')
      .setData({ type: 'FeatureCollection', features: onOutlook() ? outlookAreas() || [] : [] });
  }
  key();
}

/* ---------- The key under the map ---------- */

/* Writes the list of colors under the map. */
function key() {
  const k = $('show').value;
  const item = (c, t, cls = '') => {
    const i = el('i', { className: cls });
    if (c) {
      i.style.background = c;
    }
    return el('li', {}, i, t);
  };
  const say = t => el('li', { textContent: t });
  if (k === 'none') {
    $('key').replaceChildren();
    return;
  }
  if (k === 'warn') {
    const undrawn = current().some(
      a => a.properties.event === 'Flood Warning'
    ); /* the map leaves out other towns' river floods, so don't say there are none */
    const here = shown.map(([e, as]) => [e, as.filter(onMap)]).filter(x => x[1].length);
    $('key').replaceChildren(
      ...(here.length
        ? here.map(([e, as]) => item(EVENTS[e], `${e} ${whereIn(as)}`))
        : [
            say(
              Date.now() - live.alertsAt >= STALE
                ? "Can't check right now"
                : shown.length
                ? 'None on this part of the map'
                : undrawn
                ? place
                  ? "No storm warnings right now. Flood warnings only show here when they're for your town."
                  : 'No storm warnings right now. The flood warnings are listed above.'
                : 'None in the state right now'
            )
          ])
    );
    return;
  }
  const fs = outlookAreas();
  const name = el('li', { className: 'when', textContent: dayInfo(day).dated });
  const rows = !fs
    ? [
        say(
          live.riskTried && (k === 'cat' || live.threatTried)
            ? "Can't check right now"
            : 'Checking…'
        )
      ]
    : k === 'cat'
    ? Object.values(LEVELS).map(([n, t]) => item(COLORS[n], `${n} ${t}`))
    : [
        ...fs
          .filter(f => f.properties.n)
          .sort((a, b) => a.properties.n - b.properties.n)
          .map(f => item(f.properties.color, `${f.properties.n}%`)),
        ...(fs.some(f => f.properties.big) ? [item('', 'Intensity level', 'stripes')] : [])
      ];
  $('key').replaceChildren(name, ...(rows.length ? rows : [say('No risk areas on this map')]));
}

/* Shows the layers for the current choice and hides the rest. */
function toggle() {
  drawRisk();
  if (!map?.getLayer('risk-fill')) return;
  const v = on => (on ? 'visible' : 'none');
  for (const l of ['risk-fill', 'risk-line', 'risk-big']) {
    map.setLayoutProperty(l, 'visibility', v(onOutlook()));
  }
  for (const l of ['warn-fill', 'warn-line']) {
    map.setLayoutProperty(l, 'visibility', v($('show').value === 'warn'));
  }
}

/* ---------- Moving the map ---------- */

/* Outlook areas are bigger than counties, so step back far enough to see where the town sits in them. */
const wholeState = () => {
  if (map) {
    frame(
      [
        [VIEW.w, VIEW.s],
        [VIEW.e, VIEW.n]
      ],
      9
    );
  }
};

$('show').onchange = () => {
  picked = null;
  drawAlerts();
  want = $('show').value;
  toggle();
  if (onOutlook()) {
    wholeState();
  }
};

/* The warned area and the town together, so it's clear how they sit. */
function showWarning(a) {
  want = 'warn';
  picked = keyOf(a);
  toggle();
  drawAlerts();
  const spots = a.geometry
    ? polysOf(a.geometry).flatMap(p => p[0])
    : codes(a)
        .filter(u => counties.byId[u])
        .flatMap(u => polysOf(counties.byId[u].geometry).flatMap(p => p[0]));
  if (map && spots.length) {
    frame([...spots, place.c], 11);
  }
  toMap();
}

/* Scrolls down to the map. */
const toMap = () =>
  $('mapwrap').scrollIntoView({
    behavior: still.matches ? 'auto' : 'smooth',
    block: phone.matches ? 'center' : 'nearest'
  });

/* Opens one storm outlook on the big map. */
function showThreat(k) {
  want = k;
  toggle();
  wholeState();
  toMap();
}

/* Marks the chosen town and its county, and moves there. */
function showPlace(move) {
  if (!place || !map?.getSource('town')) return;
  setPin(place.c);
  map.setFilter('county-on', ['in', ['get', 'id'], ['literal', place.co]]);
  map.getSource('town').setData(
    place.shape
      ? {
          type: 'Feature',
          properties: {},
          geometry: { type: 'MultiPolygon', coordinates: place.shape }
        }
      : empty
  );
  if (!move) return;
  if (place.town) {
    frame(
      place.co.flatMap(id => counties.byId[id].geometry.coordinates.flatMap(p => p[0])),
      10
    );
  } else {
    map.flyTo({ center: place.c, zoom: 15, duration: still.matches ? 0 : 1800 });
  }
}

/* MY TOWN: START
   Runs when the page opens. To understand the page, begin here and follow each name to its own file.
   Uses: shared/settings.js (REFRESH), shared/helpers.js ($), shared/live-data.js (keepAlertsFresh),
     shared/places.js (counties, loadPlaces, startTown), shared/search.js (setupSearch), shared/map.js (startMap),
     warnings-nearby.js (refreshNext), forecast.js (refreshForecast), risk-data.js (keepStormsFresh), answer.js
     (render), choose-place.js (chooseTown, chooseSpot), live-map.js (addLayers, drawAlerts, drawRisk). */

'use strict';

/* New warnings arrived. */
function onAlerts() {
  render();
  drawAlerts();
}

/* New storm risk arrived. */
function onRisk() {
  render();
  drawRisk();
}

(async () => {
  setupSearch();
  try {
    startMap(
      c => {
        if (counties) {
          chooseSpot(c, false);
        }
      },
      addLayers,
      true
    );
  } catch (e) {
    console.warn('Map failed', e);
    $('map').textContent = "The map can't load on this device. Town search still works.";
  }
  if (!(await loadPlaces())) {
    $('note').textContent = "The town list didn't load. Check your connection and reload the page.";
    return;
  }
  addLayers();
  const { asked, town } = startTown();
  if (asked && !town) {
    $('note').textContent = "That link doesn't match an Alabama town. Type your town instead.";
  }
  if (town) {
    chooseTown(town);
  } else {
    render();
    refreshForecast();
  }
  keepAlertsFresh();
  keepStormsFresh();
  refreshNext();
  setInterval(refreshNext, REFRESH);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      refreshNext();
    }
  });
})();
