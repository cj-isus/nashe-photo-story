// SpotlightCard's pointer-following light, adapted for the album's own surfaces.
const surfaces = [
  '.site-nav', '.album-book', '.hero-heading', '.hero-viewport',
  '.moments-section', '#chapter-index', '#chapter-fan', '.series-section', '.album-ticket',
  '.album-ticket-face', '.site-footer', '.photo-viewer', '.viewer-header', '.viewer-media',
];
const targets = [...surfaces, 'button', 'a[href]'].join(', ');
const reach = 80;

export function mountSpotlights() {
  const preferences = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.getElementById('photo-viewer');
  const nearby = new Set();
  const active = new Map();
  const observed = new WeakSet();
  let pointer = null;
  let focus = null;
  let press = null;
  let touchTimeout;
  let frame = 0;
  let previous = 0;

  function wake() {
    if (frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(paint);
  }

  const intersection = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) nearby.add(entry.target);
      else nearby.delete(entry.target);
    }
    if (pointer || focus || active.size) wake();
  }, { rootMargin: `${reach}px` });

  function visit(node, apply) {
    if (!(node instanceof Element)) return;
    if (node.matches(targets)) apply(node);
    node.querySelectorAll(targets).forEach(apply);
  }

  function register(node) {
    if (observed.has(node)) return;
    const kind = node.matches('.hero-viewport, .hero-open, .original-print, .chapter-hit, .little-frame, [data-fan-card], .viewer-media')
      ? 'photo' : node.matches('button, a') ? 'control' : 'panel';
    node.dataset.spotlight = kind;
    observed.add(node);
    intersection.observe(node);
  }

  function forget(node) {
    if (node.isConnected) return;
    intersection.unobserve(node);
    observed.delete(node);
    nearby.delete(node);
    active.get(node)?.light.remove();
    active.delete(node);
  }

  visit(document.body, register);
  new MutationObserver((changes) => {
    for (const change of changes) {
      change.removedNodes.forEach((node) => visit(node, forget));
      change.addedNodes.forEach((node) => visit(node, register));
    }
    if (pointer || focus) wake();
  }).observe(document.body, { childList: true, subtree: true });

  function usable(node) {
    return node.isConnected && (!dialog.open || dialog.contains(node))
      && !node.closest('[hidden], [inert], .album-ticket-face[aria-hidden="true"]');
  }

  function paint(now) {
    frame = 0;
    const dt = Math.min(.05, Math.max(.001, (now - previous) / 1000));
    const reduced = preferences.matches;
    previous = now;
    const focusBox = focus?.matches(':focus-visible') && focus.isConnected ? focus.getBoundingClientRect() : null;
    const point = focusBox ? { x: focusBox.left + focusBox.width / 2, y: focusBox.top + focusBox.height / 2 } : pointer;
    const wanted = new Map();
    if (point) {
      for (const node of nearby) {
        if (!usable(node)) continue;
        if (node.matches('[data-ticket-control]')) continue; // Paint the active face in its own 3D plane.
        if (focusBox && !node.contains(focus) && node.closest('[data-ticket-control]') !== focus) continue;
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        const x = point.x - box.left;
        const y = point.y - box.top;
        const gap = Math.hypot(Math.max(0, -x, x - box.width), Math.max(0, -y, y - box.height));
        const limit = node.dataset.spotlight === 'control' ? 28 : reach;
        const presence = Math.max(0, 1 - gap / limit) ** 2;
        if (presence > .005) wanted.set(node, { x, y, presence });
      }
    }

    for (const [node, goal] of wanted) {
      if (active.get(node)?.light.parentElement === node) continue;
      if (getComputedStyle(node).position === 'static') node.classList.add('album-spotlight-anchor');
      const light = document.createElement('span');
      light.className = 'album-spotlight-light';
      light.setAttribute('aria-hidden', 'true');
      node.append(light);
      active.set(node, { light, x: goal.x, y: goal.y, opacity: 0, flare: 0 });
    }

    let moving = false;
    for (const [node, state] of active) {
      const goal = wanted.get(node);
      const target = goal?.presence ?? 0;
      const visible = usable(node);
      const fade = target > state.opacity ? .1 : .22;
      state.opacity = !visible ? 0 : approach(state.opacity, target, dt, fade, .004, reduced);
      if (state.opacity === 0) {
        state.light.remove();
        active.delete(node);
        continue;
      }
      const sameCard = press?.target instanceof Element && node.contains(press.target);
      const flare = sameCard && !reduced ? 1 : 0;
      state.flare = approach(state.flare, flare, dt, flare ? .05 : .28, .004, reduced);
      if (goal && !reduced) {
        state.x = approach(state.x, goal.x, dt, .081, .1, false);
        state.y = approach(state.y, goal.y, dt, .081, .1, false);
        moving ||= state.x !== goal.x || state.y !== goal.y;
      }
      state.light.style.setProperty('--spot-x', `${state.x.toFixed(1)}px`);
      state.light.style.setProperty('--spot-y', `${state.y.toFixed(1)}px`);
      state.light.style.setProperty('--spot-opacity', state.opacity.toFixed(3));
      state.light.style.setProperty('--spot-flare', state.flare.toFixed(3));
      moving ||= state.opacity !== target || state.flare !== flare;
    }
    if (moving) frame = requestAnimationFrame(paint);
  }

  function setPointer(event) {
    focus = null;
    pointer = { x: event.clientX, y: event.clientY };
    wake();
  }

  function clearPointer() {
    pointer = null;
    press = null;
    wake();
  }

  document.addEventListener('pointermove', (event) => {
    if (event.isPrimary && (event.pointerType !== 'touch' || press)) setPointer(event);
  }, { passive: true });
  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(touchTimeout);
    press = event;
    setPointer(event);
  }, { passive: true });
  window.addEventListener('pointerup', (event) => {
    if (press?.pointerId !== event.pointerId) return;
    press = null;
    if (event.pointerType !== 'mouse') touchTimeout = setTimeout(clearPointer, 150);
    wake();
  }, { passive: true });
  window.addEventListener('pointercancel', clearPointer, { passive: true });
  document.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget && event.pointerType !== 'touch') clearPointer();
  }, { passive: true });
  document.addEventListener('focusin', (event) => {
    if (!event.target.matches(':focus-visible')) return;
    focus = event.target;
    wake();
  });
  document.addEventListener('focusout', (event) => {
    if (event.target !== focus) return;
    focus = null;
    wake();
  });
  document.addEventListener('scroll', () => {
    if (pointer || focus) wake();
  }, { capture: true, passive: true });
  window.addEventListener('resize', wake, { passive: true });
  window.addEventListener('blur', clearPointer);
  preferences.addEventListener('change', wake);
  dialog.addEventListener('close', wake);
}

function approach(current, target, dt, duration, threshold, instant) {
  if (instant || Math.abs(target - current) < threshold) return target;
  return current + (target - current) * (1 - Math.exp(-dt / duration));
}
