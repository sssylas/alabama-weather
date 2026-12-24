/* Weather Basics page: quick checks, the radar pictures you can switch between, and the urgent warning strip for the chosen town. */
'use strict';
const done = new Set(JSON.parse(store.get('lessons') || '[]'));
function ticks() { document.querySelectorAll('#toc a').forEach(a => a.classList.toggle('done', done.has(a.hash.slice(1)))); }
document.querySelectorAll('.check').forEach(box => {
  const buttons = [...box.querySelectorAll('button')], why = box.querySelector('.why');
  buttons.forEach((b, i) => {
    b.onclick = () => {
      const ok = i === +box.dataset.ok;
      buttons.forEach(x => x.classList.remove('right', 'wrong'));
      b.classList.add(ok ? 'right' : 'wrong');
      why.textContent = b.dataset.why;
      if (ok) { done.add(box.closest('.lesson').id); store.set('lessons', JSON.stringify([...done])); ticks(); }
    };
  });
});
ticks();

/* ---------- the Selma storm ---------- */
/* The reader looks first. The circle and what it shows come only when they ask. */
const FLIP = {
  rain: ['Rain', 'It\u2019s red: \u201cHeavy precipitation or some hail\u201d on the Weather Service\u2019s scale.'],
  velocity: ['Velocity', 'Wind blowing toward the radar at over 100 mph sits right beside wind blowing away.'],
  srv: ['Storm Relative Velocity', 'With the storm\u2019s own movement taken out, about 53 mph, the couplet is easier to see.'],
  cc: ['CC', 'CC drops below 0.70 in the same spot, right where the couplet is.']
};
let flip = 'rain', told = false;
function flipTo(k) {
  flip = k; $('flip-pic').setAttribute('href', `data/radar/selma-${k}.png`); $('flip-ring').toggleAttribute('hidden', !told); $('flip-show').hidden = told;
  document.querySelectorAll('#flip .pills button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
  $('flip-say').textContent = told ? FLIP[k][1] : '';
}
document.querySelector('#flip .pills').append(...Object.entries(FLIP).map(([k, [name]]) => { const b = el('button', { type: 'button', textContent: name, onclick: () => flipTo(k) }); b.dataset.k = k; return b; }));
$('flip-show').onclick = () => { told = true; flipTo(flip); };
flipTo('rain');

function onAlerts() { strip(); }
(async () => {
  if (!await loadPlaces()) return;
  const { town } = startTown();
  if (!town) return;
  place = asPlace(town); remember(town.s);
  await outline(place);
  keepAlertsFresh();
})();
