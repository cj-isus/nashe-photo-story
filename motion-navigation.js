import { animate, spring } from './springs.js?v=1';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let sidebarId = 0;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className, label) {
  const node = element('button', className);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  return node;
}

function decorative(node) {
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function moveImmediately(state) {
  state.value = state.target;
  state.velocity = 0;
}

export function createPagination(root, { labels, onSelect, strip, initial = 0, label = 'Сцены альбома' }) {
  const indicator = decorative(element('span', 'motion-dots__indicator'));
  const buttons = labels.map((title) => button('motion-dots__button', title));
  root.classList.add('motion-dots');
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', label);
  root.replaceChildren(indicator, ...buttons);
  let selected = Math.max(0, Math.min(buttons.length - 1, initial));

  const page = spring(selected, 170, 22);
  const left = spring(0, 140, 18);
  const right = spring(0, 520, 34);
  const wake = animate([page, left, right], () => {
    indicator.style.transform = `translateX(${left.value}px)`;
    indicator.style.width = `${Math.max(8, right.value - left.value)}px`;
    if (strip) strip.style.transform = `translateX(${page.value * -100}%)`;
  });

  function alignIndicator(immediate = false) {
    const active = buttons[selected];
    if (!active?.offsetWidth) return;
    const center = active.offsetLeft + active.offsetWidth / 2;
    left.target = center - 10;
    right.target = center + 10;
    if (immediate) {
      moveImmediately(left);
      moveImmediately(right);
    }
    wake();
  }

  function select(index) {
    if (!buttons[index]) return;
    if (index !== selected) {
      const forward = index > selected;
      left.stiffness = forward ? 140 : 520;
      left.damping = forward ? 18 : 34;
      right.stiffness = forward ? 520 : 140;
      right.damping = forward ? 34 : 18;
    }
    selected = index;
    page.target = index;
    buttons.forEach((node, position) => {
      node.setAttribute('aria-pressed', String(position === selected));
      node.tabIndex = position === selected ? 0 : -1;
    });
    alignIndicator();
  }

  function choose(index) {
    select(index);
    onSelect?.(index);
  }

  buttons.forEach((node, index) => node.addEventListener('click', () => choose(index)));
  root.addEventListener('keydown', (event) => {
    const index = buttons.indexOf(event.target);
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = getComputedStyle(root).direction === 'rtl' ? -1 : 1;
    const last = buttons.length - 1;
    const destinations = {
      ArrowLeft: (index - direction + buttons.length) % buttons.length,
      ArrowRight: (index + direction + buttons.length) % buttons.length,
      Home: 0,
      End: last,
    };
    const next = destinations[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    choose(next);
    buttons[next].focus();
  });

  if (buttons.length) {
    select(selected);
    alignIndicator(true);
    new ResizeObserver(() => alignIndicator(true)).observe(root);
  }
  return { select };
}

export function createSidebar(root, {
  items,
  onSelect,
  expanded = true,
  initial = 0,
  label = 'Оглавление',
}) {
  const header = element('div', 'motion-sidebar__header');
  const heading = decorative(element('span', 'motion-sidebar__heading', label));
  const toggle = button('motion-sidebar__toggle', '');
  const arrow = decorative(element('span', 'motion-sidebar__arrow', '‹'));
  toggle.append(arrow);
  header.append(heading, toggle);

  const navigation = element('nav', 'motion-sidebar__navigation');
  navigation.id = `album-motion-sidebar-${++sidebarId}`;
  navigation.setAttribute('aria-label', label);
  toggle.setAttribute('aria-controls', navigation.id);
  const track = element('div', 'motion-sidebar__track');
  const highlight = decorative(element('span', 'motion-sidebar__highlight'));
  track.append(highlight);
  navigation.append(track);

  const width = spring(expanded ? 212 : 64, 260, 24);
  const rotation = spring(expanded ? 0 : 1, 300, 22);
  const position = spring(0, 380, 28);
  let selected = Math.max(0, Math.min(items.length - 1, initial));
  const entries = items.map(({ label: itemLabel, icon }) => {
    const control = button('motion-sidebar__item', itemLabel);
    control.title = itemLabel;
    const badge = decorative(element('span', 'motion-sidebar__icon'));
    if (icon) badge.append(icon);
    else badge.textContent = Array.from(itemLabel)[0];
    const text = decorative(element('span', 'motion-sidebar__label', itemLabel));
    control.append(badge, text);
    track.append(control);
    return { control, text, opacity: spring(expanded ? 1 : 0, 300, 26) };
  });

  root.classList.add('motion-sidebar');
  root.replaceChildren(header, navigation);
  const wake = animate([width, rotation, position, ...entries.map(({ opacity }) => opacity)], () => {
    root.style.inlineSize = `${width.value}px`;
    arrow.style.transform = `rotate(${rotation.value * 180}deg)`;
    heading.style.opacity = Math.max(0, 1 - rotation.value * 2);
    highlight.style.transform = `translateY(${position.value}px)`;
    for (const { opacity, text } of entries) {
      const visible = Math.min(1, Math.max(0, opacity.value));
      text.style.opacity = visible;
      text.style.transform = `translateX(${(1 - visible) * -10}px)`;
    }
  });

  function alignHighlight(immediate = false) {
    const active = entries[selected]?.control;
    if (!active?.offsetHeight) return;
    position.target = active.offsetTop;
    highlight.style.height = `${active.offsetHeight}px`;
    if (immediate) moveImmediately(position);
    wake();
  }

  function select(index) {
    if (!entries[index]) return;
    selected = index;
    entries.forEach(({ control }, entry) => control.setAttribute('aria-pressed', String(entry === index)));
    alignHighlight();
  }

  let pendingLabels = [];
  function setExpanded(open) {
    pendingLabels.forEach(clearTimeout);
    pendingLabels = [];
    expanded = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', `${open ? 'Свернуть' : 'Развернуть'} оглавление`);
    width.target = open ? 212 : 64;
    rotation.target = open ? 0 : 1;
    entries.forEach(({ opacity }, index) => {
      if (!open || reducedMotion.matches) {
        opacity.target = Number(open);
        return;
      }
      pendingLabels.push(setTimeout(() => {
        if (!root.isConnected) return;
        opacity.target = 1;
        wake();
      }, 60 + index * 40));
    });
    wake();
  }

  toggle.addEventListener('click', () => setExpanded(!expanded));
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !expanded) return;
    event.preventDefault();
    setExpanded(false);
    toggle.focus();
  });
  entries.forEach(({ control }, index) => control.addEventListener('click', () => {
    select(index);
    onSelect?.(index);
  }));
  select(selected);
  alignHighlight(true);
  setExpanded(expanded);
  new ResizeObserver(() => alignHighlight()).observe(track);
  return { select, setExpanded };
}
