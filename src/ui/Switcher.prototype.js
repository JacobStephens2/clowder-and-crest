export function switcher() {
  const ids = ['A', 'B', 'C'];
  const titles = ['Current guild', 'Wide guild', 'Town first'];
  let index = ids.indexOf(new URL(location.href).searchParams.get('variant'));
  if (index < 0) index = 1;
  const dock = document.createElement('div');
  dock.id = 'variant-switch';
  dock.innerHTML = '<button aria-label="Previous">←</button><span></span><button aria-label="Next">→</button>';
  document.body.append(dock);
  const move = by => {
    index = (index + by + ids.length) % ids.length;
    const id = ids[index];
    document.body.dataset.variant = id;
    dock.querySelector('span').textContent = 'PROTOTYPE   /   ' + id + ' · ' + titles[index];
    const url = new URL(location.href);
    url.searchParams.set('variant', id);
    try { history.replaceState(null, '', url); } catch {}
  };
  dock.firstChild.onclick = () => move(-1);
  dock.lastChild.onclick = () => move(1);
  window.addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, [contenteditable]')) return;
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  move(0);
}
