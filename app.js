/* A local, dependency-free photo album. No photographs leave this page. */
import { createLikeBurst } from './like-burst.js?v=1';
import { mountMotionGrid } from './motion-grid.js?v=1';
import { createPagination, createSidebar } from './motion-navigation.js?v=1';
import { mountFanCards, mountParallaxTicket } from './motion-cards.js?v=1';
import { mountSpotlights } from './spotlight.js?v=1';

(() => {
  'use strict';

  const mediaURL = (version, full = false) => (full && version.full || version.src) + (version.revision ? '?v=' + version.revision : '');
  const byId = (id) => document.getElementById(id);
  const ui = {
    grid: byId('chapter-grid'), strip: byId('little-strip'),
    status: byId('site-status'), retry: byId('retry-load'), dialog: byId('photo-viewer'),
    title: byId('viewer-title'), count: byId('viewer-count'), image: byId('viewer-image'),
    variants: byId('viewer-variants'), thumbs: byId('viewer-thumbs'),
    previous: byId('viewer-prev'), next: byId('viewer-next'), close: byId('viewer-close'),
    download: byId('viewer-download'), favorite: byId('viewer-favorite'),
    viewerStatus: byId('viewer-status'), compare: byId('viewer-compare'),
    originalFrame: byId('viewer-original'), originalImage: byId('compare-image'),
  };
  const state = {
    catalog: null, photos: new Map(), groups: new Map(), filter: 'all',
    sequence: [], index: 0, version: 'original', scope: 'all', opener: null,
    previousOverflow: '', loading: false, favorites: new Set(), heroPhotoId: null, heroVersion: null,
    compare: false, film: [],
  };
  const favoriteStorageKey = 'our-little-album:favorites:v1';
  const showFavoriteMotion = createLikeBurst(ui.favorite);
  let diagnostics = Object.freeze({ loaded: false, selected: null });
  let imageRequest = 0;
  let filterPanel;
  let disposeChapterFan;

  Object.defineProperty(window, '__albumDiagnostics', {
    configurable: true, enumerable: false, get: () => diagnostics,
  });

  try {
    const saved = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
    if (Array.isArray(saved)) state.favorites = new Set(saved.filter((id) => typeof id === 'string'));
  } catch { /* The album also works when storage is unavailable. */ }

  function report(message) {
    if (ui.status) ui.status.textContent = message;
  }

  function frameWord(count) {
    const lastTwo = count % 100;
    if (lastTwo >= 11 && lastTwo <= 14) return 'кадров';
    return count % 10 === 1 ? 'кадр' : count % 10 >= 2 && count % 10 <= 4 ? 'кадра' : 'кадров';
  }

  function allVersions(photo) {
    return [{ ...photo.original, id: 'original', label: 'Оригинал' }, ...photo.variants];
  }

  function selectedPhoto() {
    return state.photos.get(state.sequence[state.index]);
  }

  function selectedVersion(photo = selectedPhoto()) {
    return allVersions(photo).find((version) => version.id === state.version) || allVersions(photo)[0];
  }

  function updateDiagnostics() {
    const catalog = state.catalog;
    if (!catalog) return;
    const generated = catalog.photos.reduce((total, photo) => total + photo.variants.length, 0);
    diagnostics = Object.freeze({
      loaded: true,
      counts: Object.freeze({ originals: catalog.photos.length, generated, groups: catalog.groups.length,
        totalImages: catalog.photos.length + generated }),
      photoIds: Object.freeze(catalog.photos.map((photo) => photo.id)),
      photos: Object.freeze(catalog.photos.map((photo) => Object.freeze({
        id: photo.id, groupId: photo.groupId,
        versions: Object.freeze(['original', ...photo.variants.map((version) => version.id)]),
      }))),
      groups: Object.freeze(catalog.groups.map((group) => Object.freeze({
        id: group.id, photoIds: Object.freeze([...group.photoIds]),
      }))),
      filter: state.filter,
      hero: state.heroPhotoId ? Object.freeze({ photoId: state.heroPhotoId, version: state.heroVersion,
        versions: Object.freeze(catalog.cover.map(s => s.photo)) }) : null,
      selected: ui.dialog?.open ? Object.freeze({ photoId: state.sequence[state.index],
        version: state.version, scope: state.scope, index: state.index, total: state.sequence.length }) : null,
    });
  }

  function createImage(photo, version = photo.original, eager = false) {
    const image = document.createElement('img');
    image.alt = `${state.groups.get(photo.groupId)?.title || 'Наши моменты'} — ${version.label || 'оригинал'}`;
    image.width = version.width || photo.width;
    image.height = version.height || photo.height;
    image.loading = eager ? 'eager' : 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    image.src = mediaURL(version);
    return image;
  }

  function renderChapters() {
    if (!ui.grid) return;
    ui.grid.classList.toggle('is-filtered', state.filter !== 'all');
    const fragment = document.createDocumentFragment();
    state.catalog.groups.forEach((group, index) => {
      if (state.filter !== 'all' && group.id !== state.filter) return;
      const article = document.createElement('article');
      article.className = `chapter chapter--${index % 8 + 1}`;
      article.dataset.group = group.id;
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'chapter-hit';
      hit.dataset.openGroup = group.id;
      const cover = state.photos.get(group.coverId) || state.photos.get(group.photoIds[0]);
      hit.dataset.openPhoto = cover.id;
      hit.dataset.openVersion = 'original';
      hit.setAttribute('aria-label', `${group.title}, ${group.photoIds.length} ${frameWord(group.photoIds.length)}. Открыть`);
      const collage = document.createElement('span');
      collage.className = 'chapter-collage';
      const companion = state.photos.get(group.photoIds.find((id) => id !== cover.id));
      const prints = [['main', cover, cover.original]];
      if (companion) prints.push(['back', companion, companion.original]);
      collage.classList.toggle('single-print', prints.length === 1);
      prints.forEach(([position, photo, version]) => {
        const frame = document.createElement('span');
        frame.className = `chapter-photo chapter-photo--${position}`;
        frame.classList.toggle('portrait', version.height > version.width);
        const image = createImage(photo, version);
        image.alt = '';
        frame.append(image);
        collage.append(frame);
      });
      const heading = document.createElement('h3');
      heading.className = 'chapter-heading';
      const caption = document.createElement('span');
      caption.className = 'chapter-caption';
      const title = document.createElement('span');
      title.className = 'chapter-title';
      title.textContent = group.title;
      const count = document.createElement('span');
      count.className = 'chapter-count';
      count.textContent = `${group.photoIds.length} ${frameWord(group.photoIds.length)}`;
      const arrow = document.createElement('span');
      arrow.className = 'chapter-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      caption.append(title, count, arrow);
      hit.append(collage, caption);
      heading.append(hit);
      article.append(heading);
      fragment.append(article);
    });
    ui.grid.replaceChildren(fragment);
    renderChapterFan();
  }

  function renderChapterFan() {
    const fan = byId('chapter-fan');
    const group = state.groups.get(state.filter);
    disposeChapterFan?.();
    disposeChapterFan = undefined;
    fan.replaceChildren();
    fan.hidden = !group || group.photoIds.length < 2;
    if (fan.hidden) return;
    const stack = document.createElement('div');
    stack.id = 'chapter-fan-prints';
    stack.dataset.fanStack = '';
    const photos = group.photoIds.map((id) => state.photos.get(id));
    const samples = photos.length <= 3 ? photos : [photos[0], photos[Math.floor(photos.length / 2)], photos.at(-1)];
    for (const photo of samples) {
      const print = document.createElement('button');
      print.type = 'button';
      print.dataset.fanCard = '';
      print.dataset.openPhoto = photo.id;
      print.dataset.openVersion = 'original';
      print.setAttribute('aria-label', `Открыть кадр ${group.photoIds.indexOf(photo.id) + 1}. ${group.title}`);
      const image = createImage(photo);
      image.alt = '';
      print.append(image);
      stack.append(print);
    }
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'text-button';
    toggle.dataset.fanToggle = '';
    toggle.setAttribute('aria-controls', stack.id);
    toggle.textContent = 'Разложить снимки';
    fan.append(stack, toggle);
    disposeChapterFan = mountFanCards(fan);
  }

  function renderFilters() {
    const groups = [{ id: 'all', title: 'Всё вместе' }, ...state.catalog.groups];
    const root = byId('chapter-index');
    const sidebar = filterPanel = createSidebar(root, {
      items: groups.map((group) => {
        const cover = state.photos.get(group.coverId || group.photoIds?.[0]);
        const icon = cover ? createImage(cover) : document.createElement('span');
        if (cover) icon.alt = '';
        else icon.textContent = '▦';
        return { label: group.title, icon };
      }),
      expanded: false,
      onSelect(index) {
        state.filter = groups[index].id;
        if (root.querySelector('[aria-expanded=true]')) {
          sidebar.setExpanded(false);
          root.querySelector('.motion-sidebar__toggle').focus({ preventScroll: true });
        }
        renderChapters();
        byId('moments').scrollIntoView({ block: 'start' });
        updateDiagnostics();
      },
    });
  }

  function renderStrip() {
    const picker = byId('series-picker');
    const strip = ui.strip;
    if (!picker || !strip) return;
    const series = [['c', 'Кино'], ['d', 'Сказки'], ['e', 'Миниатюры'], ['a', 'Портреты'], ['b', 'Фантазии'], ['extra1', 'Этюды']];
    const previous = byId('series-prev');
    const next = byId('series-next');
    const grid = byId('series-grid');
    const view = byId('series-view');
    let frames = [];
    let disposeGrid;
    function renderSeriesView() {
      const tiled = view.getAttribute('aria-pressed') === 'true';
      disposeGrid?.();
      disposeGrid = undefined;
      strip.hidden = grid.hidden = true;
      previous.hidden = next.hidden = tiled || frames.length < 2;
      view.hidden = state.catalog.counts.generated < 2;
      view.textContent = tiled ? 'Лента' : 'Сетка';
      if (tiled) {
        grid.hidden = false;
        disposeGrid = mountMotionGrid(grid, frames);
      } else {
        grid.replaceChildren();
        strip.hidden = false;
        strip.replaceChildren(...frames);
        strip.scrollLeft = 0;
        updatePaging();
      }
    }
    function updatePaging() {
      previous.disabled = strip.scrollLeft < 2;
      next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2;
    }
    function show(id) {
      frames = [];
      state.film = state.catalog.photos.flatMap(photo => photo.variants
        .filter(scene => id === 'all' || scene.id === id)
        .map(scene => ({ photo, scene })));
      for (const {photo, scene} of state.film) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'little-frame';
        button.dataset.openPhoto = photo.id;
        button.dataset.openVersion = scene.id;
        button.dataset.openSeries = '';
        const label = document.createElement('span');
        label.textContent = scene.title || scene.label;
        const image = createImage(photo, scene);
        image.alt = '';
        button.append(image, label);
        frames.push(button);
      }
      renderSeriesView();
      for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.series === id));
      byId('series-count').textContent = frames.length + ' ' + frameWord(frames.length);
    }
    const available = series.filter(([id]) => state.catalog.photos.some((p) => p.variants.some((v) => v.id === id)));
    byId('little-things').hidden = !available.length;
    byId('series-nav').hidden = !available.length;
    picker.hidden = available.length <= 1 || state.catalog.counts.generated < 8;
    if (!available.length) return;
    available.unshift(['all','Все']);
    view.onclick = () => {
      view.setAttribute('aria-pressed', String(view.getAttribute('aria-pressed') !== 'true'));
      renderSeriesView();
    };
    picker.replaceChildren(...available.map(([id, title]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = title;
      button.dataset.series = id;
      button.setAttribute('aria-controls', 'little-strip');
      button.onclick = () => show(id);
      return button;
    }));
    const page = (direction) => strip.scrollBy({
      left: direction * strip.clientWidth * 0.85,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
    previous.onclick = () => page(-1);
    next.onclick = () => page(1);
    strip.onscroll = updatePaging;
    new ResizeObserver(updatePaging).observe(strip);
    show(available[0][0]);
  }

  function renderCover() {
    const slides = state.catalog.cover.filter(item => state.photos.has(item.photo));
    const trigger = byId('hero-open');
    const track = byId('hero-slide-track');
    const first = byId('hero-main');
    const title = byId('hero-world-title');
    let active = 0;
    track.replaceChildren(...slides.map((slide, i) => {
      const photo = state.photos.get(slide.photo);
      const image = !i && first.getAttribute('src').endsWith(photo.original.src)
        ? first : createImage(photo, photo.original, true);
      image.alt = slide.title;
      image.draggable = false;
      image.style.objectPosition = slide.position;
      if (photo.original.full) {
        image.srcset = photo.original.src + ' ' + photo.original.width + 'w, ' + photo.original.full + ' ' + photo.width + 'w';
        image.sizes = '(max-width: 760px) 90vw, (max-width: 1440px) 50vw, 710px';
      }
      return image;
    }));
    function select(index, announce = true) {
      active = (index + slides.length) % slides.length;
      const slide = slides[active];
      state.heroPhotoId = slide.photo;
      state.heroVersion = 'original';
      trigger.dataset.openPhoto = slide.photo;
      trigger.setAttribute('aria-label', 'Открыть фото «' + slide.title + '»');
      title.textContent = slide.title;
      Array.from(track.children).forEach((img, i) => {
        img.id = i === active ? 'hero-main' : '';
        img.setAttribute('aria-hidden', String(i !== active));
      });
      pager.select(active);
      if (announce) byId('hero-world-status').textContent = slide.title;
      updateDiagnostics();
    }
    const pager = createPagination(byId('hero-dots'), {
      labels: slides.map(s => s.title), label: 'Фотографии на обложке', strip: track, onSelect: select,
    });
    byId('cover-prev').onclick = () => select(active - 1);
    byId('cover-next').onclick = () => select(active + 1);
    trigger.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      select(active + (event.key === 'ArrowLeft' ? -1 : 1));
    };
    let start;
    let swiped = false;
    trigger.onpointerdown = e => {
      if (!e.isPrimary) return;
      swiped = false;
      start = [e.clientX, e.clientY];
    };
    trigger.onpointercancel = () => { start = null; };
    trigger.onpointerup = e => {
      if (!start || !e.isPrimary) return;
      const dx = e.clientX - start[0], dy = e.clientY - start[1];
      start = null;
      if (Math.abs(dx) < 38 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
      swiped = true;
      select(active + (dx < 0 ? 1 : -1));
    };
    trigger.onclick = e => { if (swiped && e.detail) e.stopPropagation(); swiped = false; };
    select(0, false);
  }


  function renderVariantControls(photo) {
    if (!ui.variants) return;
    ui.variants.hidden = !photo.variants.length;
    const focusedVersion = ui.variants.contains(document.activeElement) ? document.activeElement.dataset.version : null;
    if (ui.variants.dataset.photo !== photo.id) {
      ui.variants.dataset.photo = photo.id;
      ui.variants.replaceChildren(...allVersions(photo).map((version) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'variant-button';
        button.dataset.version = version.id;
        button.textContent = version.title || version.label || (version.id === 'a' ? 'Кино' : version.id === 'b' ? 'Фантазия' : 'Ещё версия');
        button.title = button.textContent;
        return button;
      }));
    }
    for (const button of ui.variants.querySelectorAll('[data-version]')) {
      const active = button.dataset.version === state.version;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    if (focusedVersion) {
      const buttons = [...ui.variants.querySelectorAll('[data-version]')];
      (buttons.find((button) => button.dataset.version === focusedVersion) || buttons[0])?.focus({ preventScroll: true });
    }
    requestAnimationFrame(() => {
      if (!ui.dialog?.open) return;
      ui.variants.querySelector('[aria-pressed="true"]')?.scrollIntoView({
        block: 'nearest', inline: 'nearest', behavior: 'instant',
      });
    });
  }

  function renderViewerThumbs() {
    if (!ui.thumbs) return;
    ui.thumbs.hidden = state.sequence.length < 2;
    const key = state.scope === 'series' ? state.film.map(({scene}) => scene.src).join('|') : state.sequence.join('|');
    if (ui.thumbs.dataset.sequence !== key) {
      ui.thumbs.dataset.sequence = key;
      ui.thumbs.replaceChildren(...state.sequence.map((id, index) => {
        const photo = state.photos.get(id);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'viewer-thumb';
        button.dataset.photoIndex = String(index);
        const title = state.scope === 'series' ? state.film[index].scene.title : state.groups.get(photo.groupId)?.title;
        button.setAttribute('aria-label', `Кадр ${index + 1}: ${title}`);
        const image = createImage(photo, state.scope === 'series' ? state.film[index].scene : photo.original);
        image.fetchPriority = 'low';
        image.alt = '';
        button.append(image);
        return button;
      }));
    }
    ui.thumbs.querySelectorAll('[data-photo-index]').forEach((button) => {
      const active = Number(button.dataset.photoIndex) === state.index;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    requestAnimationFrame(() => {
      if (ui.dialog.open) ui.thumbs.querySelector('[aria-current="true"]')?.scrollIntoView({
        block: 'nearest', inline: 'nearest', behavior: 'instant',
      });
    });
  }

  function updateFavorite(animate = false) {
    if (!ui.favorite) return;
    const active = state.favorites.has(`${state.sequence[state.index]}:${state.version}`);
    ui.favorite.setAttribute('aria-pressed', String(active));
    ui.favorite.setAttribute('aria-label', active ? 'Убрать из любимых' : 'В любимые');
    ui.favorite.classList.toggle('is-favorite', active);
    showFavoriteMotion(active, animate);
  }

  function renderComparison(photo) {
    photo = state.photos.get(selectedVersion().referenceId) || photo;
    const available = state.version !== 'original';
    if (!available) state.compare = false;
    ui.compare.hidden = !available;
    ui.compare.setAttribute('aria-pressed', String(state.compare));
    ui.originalFrame.hidden = !state.compare;
    ui.dialog.classList.toggle('is-comparing', state.compare);
    if (!state.compare) return;
    const source = photo.original.full || photo.original.src;
    if (ui.originalImage.getAttribute('src') === source) return;
    const error = ui.originalFrame.querySelector('.compare-error');
    error.textContent = '';
    ui.originalImage.removeAttribute('src');
    ui.originalImage.onerror = () => { error.textContent = 'Не удалось загрузить оригинал'; };
    ui.originalImage.alt = `Оригинал — ${state.groups.get(photo.groupId)?.title || 'Наш момент'}`;
    ui.originalImage.src = source;
  }

  function renderViewer() {
    const photo = selectedPhoto();
    if (!photo) return;
    const version = selectedVersion(photo);
    state.version = version.id;
    renderComparison(photo);
    if (ui.title) ui.title.textContent = state.version !== 'original' ? 'Кинолента' : state.scope === 'all' ? 'Наши моменты' : state.groups.get(photo.groupId)?.title || 'Мы';
    if (ui.count) ui.count.textContent = `${state.index + 1} / ${state.sequence.length}`;
    renderVariantControls(photo);
    renderViewerThumbs();
    updateFavorite();
    if (ui.previous) ui.previous.disabled = state.sequence.length < 2;
    if (ui.next) ui.next.disabled = state.sequence.length < 2;
    if (ui.download) {
      ui.download.href = mediaURL(version, true);
      const extension = (mediaURL(version, true)).split('?')[0].split('.').pop() || 'jpg';
      ui.download.download = `${photo.id}-${version.id}.${extension}`;
      ui.download.setAttribute('aria-label', `Скачать: ${version.label}`);
    }
    if (ui.image) {
      const request = ++imageRequest;
      const media = ui.image.closest('.viewer-media') || ui.image.parentElement;
      // The browser otherwise keeps painting the last photo under the new caption.
      const nextImage = new Image();
      nextImage.id = 'viewer-image';
      nextImage.draggable = false;
      nextImage.decoding = 'async';
      nextImage.fetchPriority = 'high';
      ui.image.replaceWith(nextImage);
      ui.image = nextImage;
      media?.classList.add('is-loading');
      media?.classList.remove('has-error');
      media?.setAttribute('aria-busy', 'true');
      if (ui.viewerStatus) ui.viewerStatus.textContent = '';
      ui.image.onload = () => {
        if (request !== imageRequest) return;
        media?.classList.remove('is-loading');
        media?.setAttribute('aria-busy', 'false');
      };
      ui.image.onerror = () => {
        if (request !== imageRequest) return;
        media?.classList.remove('is-loading');
        media?.classList.add('has-error');
        media?.setAttribute('aria-busy', 'false');
        const message = 'Не удалось открыть фото. Попробуйте другую версию.';
        if (ui.viewerStatus) ui.viewerStatus.textContent = message;
        report(message);
      };
      ui.image.alt = `${state.groups.get(photo.groupId)?.title || 'Наш момент'} — ${version.label}`;
      ui.image.width = version.width || photo.width;
      ui.image.height = version.height || photo.height;
      if (version.full && version.src !== version.full) {
        ui.image.srcset = mediaURL(version) + ' 1x, ' + mediaURL(version, true) + ' 2x';
      }
      ui.image.src = mediaURL(version, true);
    }
    updateDiagnostics();
  }

  function openViewer(photoId, versionId = 'original', scope = null, opener = document.activeElement) {
    if (!state.catalog || !ui.dialog) return;
    const photo = state.photos.get(photoId) || state.catalog.photos[0];
    const group = state.groups.get(scope || photo.groupId);
    state.scope = scope === 'series' || scope === 'all' ? scope : group?.id || 'all';
    if (state.scope === 'series') {
      state.sequence = state.film.map(item => item.photo.id);
    } else {
      state.sequence = state.scope === 'all' ? state.catalog.photos.map((item) => item.id) : [...group.photoIds];
    }
    state.index = Math.max(0, state.scope === 'series'
      ? state.film.findIndex(item => item.photo.id === photo.id && item.scene.id === versionId)
      : state.sequence.indexOf(photo.id));
    state.version = versionId;
    const alreadyOpen = ui.dialog.open;
    if (!alreadyOpen) state.compare = false;
    if (!alreadyOpen) state.opener = opener instanceof HTMLElement ? opener : null;
    renderViewer();
    if (!alreadyOpen) {
      state.previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.body.classList.add('viewer-open');
      ui.dialog.showModal();
      ui.close?.focus({ preventScroll: true });
    }
    updateDiagnostics();
  }

  function navigate(delta) {
    if (!state.sequence.length) return;
    state.index = (state.index + delta + state.sequence.length) % state.sequence.length;
    state.version = state.scope === 'series' ? state.film[state.index].scene.id : 'original';
    renderViewer();
  }

  function bindMemoryTicket() {
    const ticket = byId('album-ticket');
    const image = byId('ticket-photo');
    const link = byId('ticket-photo-open');
    const status = byId('ticket-status');
    mountParallaxTicket(ticket.querySelector('.album-ticket-stage'), (flipped) => {
      link.hidden = !flipped;
      if (!flipped) {
        status.textContent = '';
        return;
      }
      const photos = state.catalog.photos;
      const photo = photos[Math.floor(Math.random() * photos.length)];
      const title = state.groups.get(photo.groupId).title;
      image.src = photo.original.src;
      byId('ticket-scene').textContent = title;
      link.dataset.openPhoto = photo.id;
      link.setAttribute('aria-label', `Открыть случайный снимок: ${title}`);
      status.textContent = `Случайный снимок: ${title}`;
    });
  }

  function bindInteractions() {
    bindMemoryTicket();
    ui.compare.addEventListener('click', () => {
      state.compare = !state.compare;
      renderComparison(selectedPhoto());
    });
    const favorites = byId('favorites');
    function showFavorites() {
      const tiles = [];
      for (const key of [...state.favorites].reverse()) {
        const [id, versionId] = key.split(':');
        const photo = state.photos.get(id);
        if (!photo) continue;
        const version = allVersions(photo).find(v => v.id === versionId);
        if (!version) continue;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.dataset.openPhoto = id;
        tile.dataset.openVersion = versionId;
        tile.append(createImage(photo, version));
        tiles.push(tile);
      }
      byId('favorite-list').replaceChildren(...(tiles.length ? tiles : ['Нажми на сердечко у снимка, чтобы сохранить его здесь на этом устройстве.']));
      if (!favorites.open) favorites.showModal();
    }
    byId('open-favorites').onclick = () => { if (state.catalog) showFavorites(); };
    byId('close-favorites').onclick = () => favorites.close();
    ui.dialog.addEventListener('close', () => {
      if (!favorites.open) return;
      const selected = state.opener?.dataset.openPhoto;
      showFavorites();
      const item = [...byId('favorite-list').children].find(tile => tile.dataset.openPhoto === selected);
      (item || byId('close-favorites')).focus({ preventScroll: true });
    });
    document.addEventListener('click', event => {
      const root = byId('chapter-index');
      if (!root.contains(event.target) && root.querySelector('[aria-expanded=true]')) filterPanel?.setExpanded(false);
    });

    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const groupButton = target.closest('[data-open-group]');
      if (groupButton && state.catalog) {
        const group = state.groups.get(groupButton.dataset.openGroup);
        if (group) openViewer(groupButton.dataset.openPhoto || group.coverId || group.photoIds[0], groupButton.dataset.openVersion || 'original', group.id, groupButton);
        return;
      }
      const photoButton = target.closest('[data-open-photo]');
      if (photoButton) openViewer(photoButton.dataset.openPhoto, photoButton.dataset.openVersion || 'original', photoButton.hasAttribute('data-open-series') ? 'series' : null, photoButton);
    });

    for (const id of ['view-all', 'start-album']) {
      byId(id).addEventListener('click', event => {
        if (state.catalog) openViewer(state.catalog.photos[0].id, 'original', 'all', event.currentTarget);
      });
    }
    byId('random-moment').addEventListener('click', event => {
      if (!state.catalog) return;
      const photos = state.catalog.photos;
      const selected = photos[Math.floor(Math.random() * photos.length)];
      openViewer(selected.id, 'original', null, event.currentTarget);
    });

    ui.previous?.addEventListener('click', () => navigate(-1));
    ui.next?.addEventListener('click', () => navigate(1));
    ui.close?.addEventListener('click', () => ui.dialog?.close());
    ui.variants?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-version]');
      if (!button) return;
      state.version = button.dataset.version;
      renderViewer();
    });
    ui.thumbs?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-photo-index]');
      if (!button) return;
      state.index = Number(button.dataset.photoIndex);
      state.version = state.scope === 'series' ? state.film[state.index].scene.id : 'original';
      renderViewer();
    });
    ui.favorite?.addEventListener('click', () => {
      const key = state.sequence[state.index] + ':' + state.version;
      if (state.favorites.has(key)) state.favorites.delete(key);
      else state.favorites.add(key);
      try { localStorage.setItem(favoriteStorageKey, JSON.stringify([...state.favorites])); } catch { /* Optional persistence. */ }
      updateFavorite(true);
    });

    if (ui.dialog) {
      ui.dialog.setAttribute('closedby', 'any');
      ui.dialog.addEventListener('close', () => {
        document.body.style.overflow = state.previousOverflow;
        document.body.classList.remove('viewer-open');
        updateDiagnostics();
        if (state.opener?.isConnected) state.opener.focus({ preventScroll: true });
      });
      ui.dialog.addEventListener('keydown', (event) => {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          navigate(event.key === 'ArrowRight' ? 1 : -1);
        }
      });
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        ui.dialog.addEventListener('click', (event) => {
          if (event.target !== ui.dialog) return;
          const rect = ui.dialog.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) ui.dialog.close();
        });
      }
    }

    if (ui.image) {
      let swipe = null;
      const surface = ui.image.closest('.viewer-media');
      ui.image.draggable = ui.originalImage.draggable = false;
      // Let vertical gestures scroll naturally while horizontal gestures turn a page.
      surface.style.touchAction = 'pan-y';
      surface.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' || !event.isPrimary || !event.target.matches('img')) return;
        swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
      });
      surface.addEventListener('pointerup', (event) => {
        if (!swipe || swipe.id !== event.pointerId) return;
        const deltaX = event.clientX - swipe.x;
        const deltaY = event.clientY - swipe.y;
        swipe = null;
        if (Math.abs(deltaX) >= 56 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) navigate(deltaX < 0 ? 1 : -1);
      });
      surface.addEventListener('pointercancel', () => { swipe = null; });
      if (!ui.viewerStatus) {
        ui.viewerStatus = document.createElement('span');
        ui.viewerStatus.className = 'viewer-status';
        ui.viewerStatus.setAttribute('role', 'status');
        ui.viewerStatus.setAttribute('aria-live', 'polite');
        ui.image.parentElement?.append(ui.viewerStatus);
      }
    }
  }

  function validateCatalog(catalog) {
    if (!catalog || !Array.isArray(catalog.photos) || !catalog.photos.length || !Array.isArray(catalog.groups) || !catalog.groups.length) throw new Error('Empty catalog');
    const ids = new Set();
    for (const photo of catalog.photos) {
      if (!photo.id || ids.has(photo.id) || !photo.original?.src || !Array.isArray(photo.variants) || photo.variants.some((version) => !version.id || !version.src)) throw new Error('Invalid photo');
      ids.add(photo.id);
    }
    const grouped = new Set();
    for (const group of catalog.groups) {
      if (!group.id || !Array.isArray(group.photoIds) || !group.photoIds.length || group.photoIds.some((id) => !ids.has(id))) throw new Error('Invalid group');
      group.photoIds.forEach((id) => grouped.add(id));
    }
    if (grouped.size !== ids.size) throw new Error('Ungrouped photo');
    return catalog;
  }

  async function loadCatalog() {
    if (state.loading) return;
    state.loading = true;
    if (ui.retry) ui.retry.hidden = true;
    report('Загружаем наши моменты…');
    try {
      const response = await fetch('./catalog.json?v=winter-8', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
      state.catalog = validateCatalog(await response.json());
      state.photos = new Map(state.catalog.photos.map((photo) => [photo.id, photo]));
      state.groups = new Map(state.catalog.groups.map((group) => [group.id, group]));
      state.filter = 'all';
      renderFilters();
      renderChapters();
      renderStrip();
      renderCover();
      byId('album-ticket').hidden = false;
      const photos = state.catalog.photos.length;
      const groups = state.catalog.groups.length;
      const storyForms = { one: 'история', few: 'истории', many: 'историй', other: 'историй' };
      byId('album-counts').textContent = `${photos} ${frameWord(photos)} · ${groups} ${storyForms[new Intl.PluralRules('ru').select(groups)]}`;
      byId('version-total').textContent = photos + ' ' + frameWord(photos);
      report('');
      document.documentElement.classList.add('album-ready');
      updateDiagnostics();
      window.dispatchEvent(new CustomEvent('album:ready', { detail: diagnostics }));
      const query = new URLSearchParams(location.search);
      const requestedPhoto = state.photos.get(query.get('photo'));
      const requestedScene = query.get('scene') || 'original';
      if (requestedPhoto && allVersions(requestedPhoto).some((version) => version.id === requestedScene)) {
        openViewer(requestedPhoto.id, requestedScene, requestedScene === 'original' ? null : 'series', byId('hero-open'));
      } else if (requestedPhoto?.retouching?.includes(requestedScene)) {
        openViewer(requestedPhoto.id, 'original', null, byId('hero-open'));
        ui.count.textContent += ' · Открыт исходный снимок';
      }
    } catch (error) {
      report(location.protocol === 'file:' ? 'Откройте сайт по локальной ссылке, чтобы загрузить фотографии.' : 'Фотографии пока не загрузились. Попробуем ещё раз?');
      if (!ui.retry && ui.status?.parentElement) {
        ui.retry = document.createElement('button');
        ui.retry.type = 'button';
        ui.retry.className = 'retry-button';
        ui.retry.textContent = 'Повторить';
        ui.retry.addEventListener('click', loadCatalog);
        ui.status.after(ui.retry);
      }
      if (ui.retry) ui.retry.hidden = false;
      diagnostics = Object.freeze({ loaded: false, error: 'catalog-unavailable', selected: null });
    } finally {
      state.loading = false;
    }
  }

  bindInteractions();
  mountSpotlights();
  ui.retry?.addEventListener('click', loadCatalog);
  loadCatalog();
})();
