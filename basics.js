/* Weather Basics page: quick checks, and the urgent warning strip for the chosen town. */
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
function onAlerts() { strip(); }
(async () => {
  if (!await loadPlaces()) return;
  const { town } = startTown();
  if (!town) return;
  place = asPlace(town); remember(town.s);
  await outline(place);
  keepAlertsFresh();
})();
