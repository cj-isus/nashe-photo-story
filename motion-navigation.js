// Location owns the open collection and optional full-screen frame.
export function route() {
  const params = new URLSearchParams(location.search);
  const known = ['home', 'photos', 'film', 'videos', 'saved', 'search'];
  const old = { '#moments':'photos', '#series':'film', '#favorites':'saved' };
  const page = known.includes(params.get('view')) ? params.get('view') : old[location.hash] || 'home';
  return { page, filter: params.get('filter') || '', term: params.get('q') || '',
    video: params.get('video'), photo: params.get('photo'), scene: params.get('scene') || 'original' };
}

export function link(page, filter, term, item) {
  const p = new URLSearchParams();
  if (page !== 'home' || !item) p.set('view', page);
  if (filter) p.set('filter', filter);
  if (term) p.set('q', term);
  if (item?.video) p.set('video', item.id);
  else if (item) {
    p.set('photo', item.photoId);
    if (item.id !== 'original') p.set('scene', item.id);
  }
  return '?' + p;
}

export function onSwipe(surface, move) {
  let swipe;
  surface.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    swipe = e.isPrimary ? { id:e.pointerId, x:e.clientX, y:e.clientY } : null;
  });
  surface.addEventListener('pointerup', e => {
    if (swipe?.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)*1.3) {
      surface.addEventListener('click', suppress, {capture:true, once:true});
      setTimeout(() => surface.removeEventListener('click', suppress, true), 350);
      move(dx < 0 ? 1 : -1);
    }
  });
  function suppress(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  surface.addEventListener('pointercancel', () => { swipe = null; });
}