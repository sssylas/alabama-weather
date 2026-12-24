/* WEATHER BASICS: THE LESSONS
   The lessons themselves are in basics.html. This opens one at a time and remembers which are done.
   Uses: shared/helpers.js ($, el, store). */

'use strict';

/* ---------- Which lessons are done ---------- */

/* The lessons they've finished, saved on this device. */
const done = new Set(JSON.parse(store.get('lessons') || '[]'));

/* Puts a check by each finished lesson, and counts them. */
function ticks() {
  document.querySelectorAll('.course').forEach(c => {
    const all = [...c.querySelectorAll('a')];
    const n = all.filter(a => done.has(a.hash.slice(1))).length;
    all.forEach(a => a.classList.toggle('done', done.has(a.hash.slice(1))));
    c.querySelector('.got').textContent =
      n === all.length ? 'All done' : n ? `${n} of ${all.length} done` : `${all.length} lessons`;
  });
}

document.querySelectorAll('.check').forEach(box => {
  const buttons = [...box.querySelectorAll('button')];
  const why = box.querySelector('.why');
  buttons.forEach((b, i) => {
    b.onclick = () => {
      const ok = i === +box.dataset.ok;
      buttons.forEach(x => x.classList.remove('right', 'wrong'));
      b.classList.add(ok ? 'right' : 'wrong');
      why.textContent = b.dataset.why;
      if (ok) {
        done.add(box.closest('.lesson').id);
        store.set('lessons', JSON.stringify([...done]));
        ticks();
      }
    };
  });
});

document.querySelectorAll('.course > p').forEach(p => p.after(el('p', { className: 'got' })));

ticks();

/* ---------- One lesson at a time ---------- */

/* No lesson in the address shows the menu. #r-rain opens that lesson, so links from other pages and the Back button work.
   Without this script, every lesson is on one long page. */
const LIST = [...document.querySelectorAll('#toc a')].map(a => ({
  a,
  id: a.hash.slice(1),
  course: a.closest('.course')
}));

/* A lesson's pictures only download when it opens. */
function wake(box) {
  for (const i of box.querySelectorAll('image[data-href]')) {
    if (i.getAttribute('href') !== i.dataset.href) {
      i.setAttribute('href', i.dataset.href);
    }
  }
}

/* Opens the lesson named in the address. With no name, shows the menu. */
function open(move) {
  const i = LIST.findIndex(x => x.id === location.hash.slice(1));
  const x = LIST[i];
  $('lessons').classList.toggle('menu', !x);
  LIST.forEach((y, k) => {
    $(y.id).classList.toggle('on', k === i);
    if (k === i) {
      y.a.setAttribute('aria-current', 'true');
    } else {
      y.a.removeAttribute('aria-current');
    }
  });
  document.querySelectorAll('.course').forEach(c => c.classList.toggle('on', c === x?.course));
  document.title = x
    ? `${x.a.textContent} | Weather basics for Alabama`
    : 'Weather basics for Alabama';
  if (x) {
    wake($(x.id));
    const mine = LIST.filter(y => y.course === x.course);
    const name = y => y.course.querySelector('h2').textContent;
    const next = LIST[i + 1];
    const back = LIST[i - 1];
    $('where-text').textContent = `${name(x)}: ${mine.indexOf(x) + 1} of ${mine.length}`;
    $('next').replaceChildren(
      ...[
        next
          ? el(
              'a',
              { className: 'button go', href: '#' + next.id },
              el('small', {
                textContent: next.course === x.course ? 'Next' : `Next part: ${name(next)}`
              }),
              next.a.textContent
            )
          : el(
              'a',
              { className: 'button go', href: '#all' },
              el('small', { textContent: 'That\u2019s the last one' }),
              'Back to all lessons'
            ),
        back &&
          el(
            'a',
            { className: 'button', href: '#' + back.id },
            el('small', { textContent: 'Back' }),
            back.a.textContent
          )
      ].filter(Boolean)
    );
  }
  if (move) {
    scrollTo(0, 0);
    const h = x ? $(x.id).querySelector('h2') : document.querySelector('#lessons h1');
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }
}

addEventListener('hashchange', () => open(true));

open(!!location.hash);

/* WEATHER BASICS: RADAR PICTURES
   Draws on top of the saved radar pictures, and runs the ones you can switch between.
   Uses: shared/helpers.js ($, el, list), shared/time.js (formatDate, clock), lessons.js (wake). */

'use strict';

/* ---------- Real radar pictures ---------- */

/* The radar pictures are in the page already. This is what to draw on each picture, from data/storms/stills.json. */
let STILLS = null;

/* The color of each warning's outline. */
const OUTLINE = {
  'Tornado Warning': ['#ff2020', 'red'],
  'Severe Thunderstorm Warning': ['#ffd400', 'yellow'],
  'Flash Flood Warning': ['#19e06a', 'green']
};

/* Draws the county lines, warnings, towns and circle on one picture. */
function markPic(svg) {
  const x = STILLS?.[svg.dataset.s];
  const has = k => k in svg.dataset;
  if (!x) return;
  const both = (cls, shape) => `<g class="${cls}"><g class="under">${shape}</g>${shape}</g>`;
  const [cx, cy, r] = x.ring || [];
  svg.querySelector('.lay').innerHTML =
    `<path class="co" d="${x.lines}"/>` +
    (has('warn')
      ? x.warn
          .map(w => `<g style="--c:${OUTLINE[w.e][0]}">${both('was', `<path d="${w.d}"/>`)}</g>`)
          .join('')
      : '') +
    (has('shape') && x.shape ? both('bend', `<path d="${x.shape}"/>`) : '') +
    (has('ring') && r ? both('here', `<circle cx="${cx}" cy="${cy}" r="${r}"/>`) : '') +
    (has('few')
      ? ''
      : x.towns
          .map(
            ([n, tx, ty, left]) =>
              `<circle class="dot" cx="${tx}" cy="${ty}" r="7"/><text x="${
                left ? tx - 14 : tx + 14
              }" y="${ty + 10}" text-anchor="${left ? 'end' : 'start'}">${n}</text>`
          )
          .join(''));
}

/* ---------- Pictures you can switch between ---------- */

/* The reader looks first. The circle and what it shows come only when they ask. */
const FLIPS = {
  selma: [
    [
      'selma',
      'rain',
      'Reflectivity',
      'It\u2019s red: \u201cHeavy precipitation or some hail\u201d on the Weather Service\u2019s scale.'
    ],
    [
      'selma',
      'wind',
      'Velocity',
      'Wind blowing toward the radar at over 80 mph sits right beside wind blowing away.'
    ],
    [
      'selma',
      'srv',
      'Storm Relative Velocity',
      'With the storm\u2019s own movement taken out, about 53 mph, the couplet is easier to see.'
    ],
    ['selma', 'cc', 'CC', 'CC drops below 0.70 in the same spot, right where the couplet is.']
  ],
  huntsville: [
    [
      'huntsville',
      'rain',
      'Reflectivity',
      'Here\u2019s the hook: a curl of heavy rain at the bottom left of the storm.'
    ],
    [
      'huntsville',
      'wind',
      'Velocity',
      'Almost all of the wind here is blowing toward the radar, so the turning is hard to see.'
    ],
    [
      'huntsville',
      'srv',
      'Storm Relative Velocity',
      'With the storm\u2019s own movement taken out, about 45 mph, green sits beside red.'
    ],
    [
      'huntsville',
      'cc',
      'CC',
      'CC only dips a little here, to about 0.89. Six minutes later it drops to about 0.80. Press Play on our radar to see it.'
    ]
  ],
  birmingham: [
    ['birmingham', 'rain', 'Reflectivity', 'The line pushes out ahead here, over Mountain Brook.'],
    [
      'birmingham',
      'wind',
      'Velocity',
      'The pale colors are wind blowing away from the radar at over 70 mph, up where the beam is.'
    ]
  ],
  hoover: [
    ['hoover', 'rain', '7:39 PM', 'Heavy rain in the circle.'],
    [
      'hoover/later',
      'rain',
      '8:40 PM',
      'An hour later, there\u2019s still heavy rain in the circle.'
    ],
    ['hoover/later2', 'rain', '9:39 PM', 'Two hours later, it\u2019s still there.'],
    [
      'hoover/later3',
      'rain',
      '10:40 PM',
      'Three hours later, there\u2019s still heavy rain in the same place.'
    ]
  ],
  miss: [
    [
      'tuskegee',
      'rain',
      'Radar 11 miles away',
      'Up close, you can see the hook right by Tuskegee.'
    ],
    [
      'tuskegee-far',
      'rain',
      'Radar 84 miles away',
      'Two minutes later from far away, the picture is blocky and the hook is gone.'
    ]
  ],
  srv: [
    [
      'plantersville',
      'wind',
      'Velocity',
      'Almost everything is green or blue. The whole storm was racing toward the radar at about 63 mph.'
    ],
    [
      'plantersville',
      'srv',
      'Storm Relative Velocity',
      'Take that movement out, and bright red shows up right beside green. That\u2019s the couplet.'
    ]
  ],
  cc: [
    ['plantersville', 'srv', 'Storm Relative Velocity', 'The couplet is here.'],
    ['plantersville', 'cc', 'CC', 'CC drops to about 0.60 in the same spot.']
  ]
};

/* Which picture each box is showing. */
const SHOWN = {};

/* Switches a box to picture number k. */
function flipTo(key, k, told) {
  const box = document.querySelector(`.flip[data-f=${key}]`);
  const svg = box.querySelector('svg');
  const all = FLIPS[key];
  const [still, v, , say] = all[k];
  const [id, part] = still.split('/');
  const x = STILLS?.[still];
  SHOWN[key] = { k, told };
  svg.dataset.s = still;
  if (told) {
    svg.dataset.ring = '';
  } else {
    delete svg.dataset.ring;
  }
  svg.querySelector('image').dataset.href = `data/storms/${id}/${part ? part + '-' : ''}${v}.png`;
  if (box.closest('.lesson').classList.contains('on')) {
    wake(box);
  }
  markPic(svg);
  box.querySelector('.pic a').href = `radar.html?storm=${id}&view=${v}${part ? '&at=' + part : ''}`;
  if (x) {
    const t = new Date(x.t);
    const kinds = [...new Set(x.warn.map(w => w.e))];
    box.querySelector('.shot').textContent = `${formatDate(t, {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    })}, ${clock(t)}`;
    box.querySelector('.outs').textContent = kinds.length
      ? `Outlines: ${list(kinds.map(e => `${e} (${OUTLINE[e][1]})`))}, out at that time.`
      : '';
  }
  box.querySelectorAll('.pills button').forEach((b, i) => b.setAttribute('aria-pressed', i === k));
  box.querySelector('.say').textContent = told ? say : '';
  box.querySelector('.show').hidden = told;
}

for (const box of document.querySelectorAll('.flip')) {
  const key = box.dataset.f;
  const show = el('button', {
    type: 'button',
    className: 'main show',
    textContent: 'Show me where',
    onclick: () => flipTo(key, SHOWN[key].k, true)
  });
  const say = el('p', { className: 'say' });
  say.setAttribute('aria-live', 'polite');
  const pills = el(
    'div',
    { className: 'pills' },
    ...FLIPS[key].map(([, , name], k) =>
      el('button', {
        type: 'button',
        textContent: name,
        onclick: () => flipTo(key, k, SHOWN[key].told)
      })
    )
  );
  pills.setAttribute('role', 'group');
  pills.setAttribute('aria-label', 'Pictures');
  box.prepend(pills);
  box.append(el('p', { className: 'fine outs' }), say, show);
  flipTo(key, 0, false);
}

/* ---------- The radar beam ---------- */

/* The pulse goes out and back twice, then stays still. */
$('replay').hidden = matchMedia('(prefers-reduced-motion: reduce)').matches;

$('replay').onclick = () => {
  const s = document.querySelector('#r-what .scene');
  s.classList.add('off');
  s.getBoundingClientRect();
  s.classList.remove('off');
};

/* WEATHER BASICS: START
   Runs when the page opens.
   Uses: shared/settings.js (SITES), shared/helpers.js ($, milesText), shared/geometry.js (miles),
     shared/live-data.js (keepAlertsFresh, strip), shared/places.js (place, asPlace, outline), shared/search.js
     (justAsk), radar-pictures.js (STILLS, markPic, FLIPS, SHOWN, flipTo). */

'use strict';

(async () => {
  try {
    const r = await fetch('data/storms/stills.json');
    if (!r.ok) throw new Error(r.status);
    STILLS = await r.json();
  } catch (e) {
    console.warn('Marks failed', e);
    return;
  }
  document.querySelectorAll('.pic svg').forEach(markPic);
  for (const key in FLIPS) {
    flipTo(key, SHOWN[key].k, SHOWN[key].told);
  }
})();

/* New warnings arrived. If the town has an urgent one, the red strip shows. */
function onAlerts() {
  strip();
}

(async () => {
  const town = await justAsk();
  if (!town) return;
  place = asPlace(town);
  const near = SITES.map(s => ({ s, d: miles(s.c, place.c) })).sort((a, b) => a.d - b.d)[0];
  $('closest').textContent = `The closest radar to ${place.mid} is the ${
    near.s.name
  } one, about ${milesText(near.d)} away.`;
  /* The town's own spot under the beam. Past 115 miles would be off the picture. */
  if (near.d <= 115) {
    const x = 60 + 5.2 * near.d;
    const y = 360 + 0.01 * near.d ** 2;
    $('mine').innerHTML = `<circle cx="${x}" cy="${y}" r="11"/><text x="${Math.min(
      Math.max(x, 60 + 12 * place.mid.length + 45),
      620
    )}" y="${y + 40}" text-anchor="middle">${place.mid}</text>`;
  }
  await outline(place);
  keepAlertsFresh();
})();
