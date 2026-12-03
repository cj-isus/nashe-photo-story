import { animate, spring } from './springs.js?v=1';

export function mountFanCards(root) {
  const stack = root.querySelector('[data-fan-stack]');
  const toggle = root.querySelector('[data-fan-toggle]');
  const buttons = [...stack.querySelectorAll('[data-fan-card]')];
  const middle = Math.floor(buttons.length / 2);
  const spread = spring(0, 220, 18);
  const cards = buttons.map(button => ({
    button,
    lift: spring(0, 420, 20),
    scale: spring(1, 420, 22),
  }));
  const springs = [spread, ...cards.flatMap(card => [card.lift, card.scale])];
  const listeners = new AbortController();
  const { signal } = listeners;
  let pinned = false;
  let hovered = null;
  let pointerInside = false;
  let focused = null;
  let space = 0;

  const wake = animate(springs, () => {
    const fan = spread.value;
    for (const [index, card] of cards.entries()) {
      const distance = index - middle;
      const x = distance * (6 + fan * (space - 6));
      const y = Math.abs(distance) * fan * 12 + card.lift.value;
      const rotation = distance * (3 + fan * 9);
      card.button.style.transform = `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${card.scale.value})`;
    }
  });

  function update() {
    const expanded = pinned || pointerInside || focused !== null;
    const active = focused ?? hovered;
    spread.target = expanded ? 1 : 0;
    toggle.setAttribute('aria-expanded', String(expanded));
    for (const [index, card] of cards.entries()) {
      const selected = card.button === active;
      card.lift.target = selected ? -22 : 0;
      card.scale.target = selected ? 1.06 : 1;
      card.button.style.zIndex = selected ? '5' : index === middle ? '3' : '2';
    }
    wake();
  }

  toggle.addEventListener('click', () => {
    pinned = toggle.getAttribute('aria-expanded') !== 'true';
    update();
  }, { signal });
  stack.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    pointerInside = true;
    update();
  }, { signal });
  stack.addEventListener('pointerleave', () => {
    pointerInside = false;
    hovered = null;
    update();
  }, { signal });
  stack.addEventListener('focusin', event => {
    focused = event.target.closest('[data-fan-card]');
    update();
  }, { signal });
  stack.addEventListener('focusout', event => {
    focused = stack.contains(event.relatedTarget) ? focused : null;
    update();
  }, { signal });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    event.preventDefault();
    event.stopPropagation();
    pinned = false;
    hovered = null;
    pointerInside = false;
    toggle.focus();
    update();
  }, { signal });
  for (const card of cards) {
    card.button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered = card.button;
      update();
    }, { signal });
    card.button.addEventListener('click', () => {
      card.lift.velocity = -260;
      wake();
    }, { signal });
  }

  function measure() {
    const steps = Math.max(1, middle, buttons.length - 1 - middle);
    const openRoom = (stack.clientWidth - buttons[0].offsetWidth) / 2 - 20;
    space = Math.min(78, Math.max(0, openRoom / steps));
    update();
  }

  const resize = new ResizeObserver(measure);
  resize.observe(stack);
  measure();
  return () => {
    listeners.abort();
    resize.disconnect();
  };
}

const ticketTilt = 14;
const ticketDepth = 12;

export function mountParallaxTicket(root, onFlip = () => {}) {
  const control = root.querySelector('[data-ticket-control]');
  const front = control.querySelector('[data-ticket-front]');
  const back = control.querySelector('[data-ticket-back]');
  const glare = control.querySelector('[data-ticket-glare]');
  const layers = [...control.querySelectorAll('[data-ticket-layer]')];
  const pitch = spring(0, 220, 18);
  const yaw = spring(0, 220, 18);
  const flipped = spring(0, 170, 15);
  const shine = spring(0, 300, 26);
  const scale = spring(1, 300, 18);
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new AbortController();
  const { signal } = listeners;
  let backShown = false;
  let pressPointer = null;

  const wake = animate([pitch, yaw, flipped, shine, scale], () => {
    control.style.transform = `rotateX(${pitch.value}deg) rotateY(${yaw.value + flipped.value}deg) scale(${scale.value})`;
    for (const layer of layers) {
      const offset = Number(layer.dataset.ticketLayer) * ticketDepth / ticketTilt;
      layer.style.transform = `translate(${yaw.value * offset}px, ${-pitch.value * offset}px)`;
    }
    glare.style.opacity = String(Math.min(1, Math.max(0, shine.value)));
  });

  function resetTilt() {
    pitch.target = yaw.target = shine.target = 0;
    wake();
  }

  function updateFace() {
    control.setAttribute('aria-pressed', String(backShown));
    front.setAttribute('aria-hidden', String(backShown));
    back.setAttribute('aria-hidden', String(!backShown));
  }

  root.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || motionPreference.matches || backShown) return;
    const bounds = root.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
    pitch.target = (1 - 2 * y) * ticketTilt;
    yaw.target = (2 * x - 1) * ticketTilt;
    shine.target = 1;
    glare.style.setProperty('--glare-x', `${x * 100}%`);
    glare.style.setProperty('--glare-y', `${y * 100}%`);
    wake();
  }, { signal });
  root.addEventListener('pointerleave', resetTilt, { signal });
  motionPreference.addEventListener('change', resetTilt, { signal });
  control.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || motionPreference.matches) return;
    pressPointer = event.pointerId;
    scale.target = 0.97;
    wake();
  }, { signal });
  function release(event) {
    if (event.pointerId !== pressPointer) return;
    pressPointer = null;
    scale.target = 1;
    wake();
  }
  window.addEventListener('pointerup', release, { signal });
  window.addEventListener('pointercancel', release, { signal });
  control.addEventListener('click', () => {
    backShown = !backShown;
    flipped.target = backShown ? 180 : 0;
    if (backShown) resetTilt();
    scale.velocity += 1.5;
    updateFace();
    onFlip(backShown);
    wake();
  }, { signal });

  updateFace();
  wake();
  return () => listeners.abort();
}
