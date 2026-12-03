// Unit-mass springs. Match the reference's four integration steps per frame.
export const spring = (value, stiffness, damping) => ({
  value,
  target: value,
  velocity: 0,
  stiffness,
  damping,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const atRest = (item) => Math.abs(item.value - item.target) < 0.001 && Math.abs(item.velocity) < 0.01;

export function animate(springs, render) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = null;
  let previous;

  function tick(now) {
    frame = null;
    const elapsed = clamp((now - previous) / 1000, 0, 1 / 30);
    const step = elapsed / 4;
    previous = now;
    let moving = false;
    for (const item of springs) {
      if (!reduced.matches) {
        for (let substep = 0; substep < 4; substep++) {
          const pull = (item.target - item.value) * item.stiffness;
          item.velocity += (pull - item.velocity * item.damping) * step;
          item.value += item.velocity * step;
        }
      }
      if (reduced.matches || atRest(item)) {
        item.value = item.target;
        item.velocity = 0;
      } else {
        moving = true;
      }
    }
    const pending = render(now, elapsed, reduced.matches) === true;
    if (!reduced.matches && (moving || pending)) frame = requestAnimationFrame(tick);
  }

  return function wake() {
    if (frame !== null) return;
    previous = performance.now();
    if (reduced.matches) tick(previous);
    else frame = requestAnimationFrame(tick);
  };
}
