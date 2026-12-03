const gridDisposers = new WeakMap();

export function mountMotionGrid(grid, frameButtons) {
  gridDisposers.get(grid)?.();
  const frames = Array.from(frameButtons);
  const rowSize = Math.ceil(frames.length / 2);
  const rows = [frames.slice(0, rowSize), frames.slice(rowSize)]
    .filter((row) => row.length > 0)
    .map((row) => {
      const element = document.createElement('div');
      element.className = 'motion-grid-row';
      element.append(...row);
      return element;
    });

  grid.classList.add('motion-grid');
  grid.replaceChildren(...rows);
  grid.scrollLeft = 0;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 721px) and (hover: hover) and (pointer: fine)');
  const listening = new AbortController();
  const options = { passive: true, signal: listening.signal };

  function reset() {
    grid.style.removeProperty('--grid-displacement');
  }

  grid.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduced.matches || !wide.matches) return;
    const box = grid.getBoundingClientRect();
    if (box.width === 0) return;
    const position = (event.clientX - box.left) / box.width;
    const distance = (2 * Math.min(1, Math.max(0, position)) - 1) * 16;
    grid.style.setProperty('--grid-displacement', `${distance}px`);
  }, options);
  grid.addEventListener('pointerleave', reset, options);
  grid.addEventListener('pointercancel', reset, options);
  reduced.addEventListener('change', reset, options);
  wide.addEventListener('change', reset, options);

  const dispose = () => {
    if (gridDisposers.get(grid) !== dispose) return;
    listening.abort();
    reset();
    gridDisposers.delete(grid);
  };
  gridDisposers.set(grid, dispose);
  return dispose;
}
