/* WHO TO TRUST
   The three real forecasts to tap through, the share-or-not questions, and the reader's own Weather Service office.
   The forecaster cards themselves are in trust.html.
   Uses: shared/helpers.js ($, el, list), shared/live-data.js (keepAlertsFresh, strip), shared/places.js (counties,
     place, asPlace, outline), shared/search.js (justAsk). */

'use strict';

/* ---------- Three real forecasts ---------- */

/* Three real Weather Service pictures of the same storm, oldest first. */
const REAL_DAYS = [
  {
    name: 'Two days before',
    pic: 'december-4',
    made: 'December 4, 2026',
    say: 'Sunday afternoon and evening. Tornadoes, and gusts up to 60 mph.',
    alt: 'Made December 4 at 2:58 AM. Severe weather risk Sunday, level 3 of 5. Sunday afternoon and evening.'
  },
  {
    name: 'The day before',
    pic: 'december-5',
    made: 'December 5, 2026',
    say: 'Now there are hours: 9 AM to midnight. Large hail is added, gusts go up to 70 mph, and a second map shows the timing.',
    alt: 'Made December 5 at 1:58 AM. Severe storms likely Sunday, level 3 of 5. 9 AM to midnight, with a map of the timing.'
  },
  {
    name: 'That morning',
    pic: 'december-6',
    made: 'December 6, 2026',
    say: 'The timing map now has three parts, so each area gets its own hours. The level 3 area got smaller and moved north.',
    alt: 'Made December 6 at 7:16 AM. Severe storms likely today, level 3 of 5. The timing map has three parts.'
  }
];

/* The box they show in. */
const daysBox = $('days');

/* Shows number i. */
function showDay(i) {
  const d = REAL_DAYS[i];
  const img = daysBox.querySelector('img');
  img.src = `data/trust/${d.pic}.webp`;
  img.alt = `National Weather Service Birmingham graphic. ${d.alt}`;
  $('days-cap').textContent = `Old forecast: ${d.made}. Not for today.`;
  daysBox.querySelector('.say').textContent = d.say;
  daysBox
    .querySelectorAll('.pills button')
    .forEach((b, k) => b.setAttribute('aria-pressed', k === i));
}

daysBox
  .querySelector('.pills')
  .append(
    ...REAL_DAYS.map((d, i) =>
      el('button', { type: 'button', textContent: d.name, onclick: () => showDay(i) })
    )
  );

showDay(0);

/* ---------- Would you share it? ---------- */

/* Only the first answer to each one counts. */
const firstTry = new Map();

/* Every question on the page. */
const questions = [...document.querySelectorAll('#share .check')];

questions.forEach(box => {
  const buttons = [...box.querySelectorAll('button')];
  const ok = +box.dataset.ok;
  buttons.forEach((b, i) => {
    b.onclick = () => {
      if (!firstTry.has(box)) {
        firstTry.set(box, i === ok);
      }
      buttons.forEach(x => x.classList.remove('right', 'wrong'));
      b.classList.add(i === ok ? 'right' : 'wrong');
      box.querySelector('.why').textContent = b.dataset.why;
      const after = box.parentNode.querySelector('.after');
      if (after) {
        after.hidden = false;
      }
      if (firstTry.size === questions.length) {
        $('score').textContent = `You got ${[...firstTry.values()].filter(Boolean).length} of ${
          questions.length
        } on the first try.`;
      }
    };
  });
});

/* ---------- Start ---------- */

/* The Weather Service offices, by their codes. */
const OFFICE = { BMX: 'Birmingham', HUN: 'Huntsville', MOB: 'Mobile', TAE: 'Tallahassee' };

/* New warnings arrived. If the town has an urgent one, the red strip shows. */
function onAlerts() {
  strip();
}

(async () => {
  const town = await justAsk();
  if (!town) return;
  place = asPlace(town);
  const mine = [...new Set(place.co.map(id => counties.byId[id].properties.o))];
  $('mine-office').textContent = `Forecasts and warnings for ${
    place.mid
  } come from the National Weather Service in ${list(mine.map(o => OFFICE[o]))}.`;
  for (const o of mine) {
    document.querySelector(`.offices [data-o=${o}]`).classList.add('mine');
  }
  await outline(place);
  keepAlertsFresh();
})();
