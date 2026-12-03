import { animate, spring } from './springs.js?v=1';

// The album owns the saved state. This effect just renders the state it receives.
export function createLikeBurst(button, { icon = button.querySelector('svg'), counter = null } = {}) {
  const size = spring(1, 520, 13);
  const fill = spring(0, 300, 26);
  const roll = spring(0, 260, 20);
  const numbers = counter ? [document.createElement('span'), document.createElement('span')] : [];
  if (counter) {
    counter.classList.add('like-burst-counter');
    counter.setAttribute('aria-hidden', 'true');
    counter.replaceChildren(...numbers);
  }
  const layer = document.createElement('span');
  layer.className = 'like-burst-particles';
  layer.setAttribute('aria-hidden', 'true');
  const particles = Array.from({ length: 8 }, (_, index) => {
    const particle = document.createElement('i');
    layer.append(particle);
    return { particle, angle: index * Math.PI / 4 + 0.2 };
  });
  button.classList.add('has-like-burst');
  button.append(layer);
  let burstAt = -Infinity;

  let currentCount = 0;
  const wake = animate([size, fill, roll], (now, _, reduced) => {
    const y = size.value;
    icon.style.transform = `scale(${y * (2 - Math.min(y, 1.15))}, ${y})`;
    const opacity = Math.max(0, Math.min(1, fill.value));
    icon.style.setProperty('--like-fill', `${opacity * 100}%`);

    const progress = reduced ? 1 : Math.max(0, Math.min(1, (now - burstAt) / 550));
    const spread = 1 - (1 - progress) ** 3;
    particles.forEach(({ particle, angle }, index) => {
      const distance = 10 + spread * (22 + (index % 2) * 6);
      const x = Math.cos(angle) * distance;
      const offsetY = Math.sin(angle) * distance;
      particle.style.transform = `translate(${x}px, ${offsetY}px) scale(${1 - 0.7 * progress})`;
      particle.style.opacity = String(1 - progress ** 2);
    });
    if (counter) {
      numbers[0].style.transform = `translateY(${-100 * roll.value}%)`;
      numbers[1].style.transform = `translateY(${100 * (1 - roll.value)}%)`;
    }
    return progress < 1;
  });

  return function showFavorite(active, withFeedback = false, count = currentCount) {
    fill.target = Number(active);
    if (withFeedback) {
      size.value = active ? 0.6 : 0.85;
      size.velocity = active ? 9 : 3;
      burstAt = active ? performance.now() : -Infinity;
    } else {
      fill.value = fill.target;
      fill.velocity = 0;
      size.value = size.target;
      size.velocity = 0;
      burstAt = -Infinity;
    }
    if (counter) {
      const direction = Math.sign(count - currentCount);
      numbers[0].textContent = String(direction < 0 ? count : currentCount);
      numbers[1].textContent = String(direction < 0 ? currentCount : count);
      roll.target = direction < 0 ? 0 : 1;
      roll.value = withFeedback && direction ? 1 - roll.target : roll.target;
      roll.velocity = 0;
      currentCount = count;
    }
    wake();
  };
}
