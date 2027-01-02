import { byId, icon, mediaURL, node, setHeart } from './motion-cards.js?v=atlas-7';
import { onSwipe } from './motion-navigation.js?v=atlas-7';

export function mountSpotlights(state, open) {
  const covers = state.recent.filter(item=>item.ordinal <= 6);
  if (!covers.length) covers.push(...state.film.slice(0,5));
  if (state.videos.length===1) covers.unshift(state.videos[0]);
  const pages = byId('cover-pages');
  const cover = byId('cover');
  const screen = byId('hero-image');
  const title = byId('hero-title');
  let at = 0;
  let previous;
  let token = 0;
  const buttons = covers.map((item,index)=>{
    const button=node('button');
    button.setAttribute('aria-label',item.title);
    button.onclick=()=>show(index);
    return button;
  });
  pages.replaceChildren(...buttons);
  function paint(item) {
    previous=item;
    state.hero=item;
    const movie=!!item.video;
    cover.classList.toggle('movie-cover',movie);
    byId('hero-type').textContent=movie?'Видео  ·  '+item.duration:'Сцены  ·  '+item.subtitle;
    const main=byId('hero-open');
    main.innerHTML=movie?icon('play')+'Смотреть видео':icon('photo')+'Открыть кадр';
    main.setAttribute('aria-label',main.textContent+' — '+item.title);
    const other=byId('hero-video');
    other.hidden=!movie&&!item.videoKey;
    if(!other.hidden) {
      const related=state.items.get(movie?item.posterKey:item.videoKey);
      other.innerHTML=movie?icon('photo')+'Фото':icon('play')+'Видео';
      other.setAttribute('aria-label',movie?'Открыть исходное фото':'Смотреть видео — '+related.title);
      other.onclick=()=>open(related);
    } else other.onclick=null;
    title.classList.toggle('long',item.title.length>13);
    const words=item.title.split(' ');
    title.textContent=words.shift()+' ';
    const emphasis=node('em','',words.join(' '));
    if(emphasis.textContent) {
      emphasis.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 240 24" preserveAspectRatio="none"><path d="M1 17C64 5 139 1 232 8Q233 9 228 9C163 7 110 12 74 18" /></svg>');
      title.append(emphasis);
    }
    setHeart(byId('hero-favorite'),state.favorites.has(item.key),item);
    buttons.forEach((b,i)=>i===at ? b.setAttribute('aria-current','true') : b.removeAttribute('aria-current'));
  }
  async function show(index) {
    at=(index+covers.length)%covers.length;
    const item=covers[at];
    const request=++token;
    if (item===previous) return;
    const photo=previous ? new Image() : byId('hero-main');
    photo.id='hero-main';
    photo.alt='';
    photo.fetchPriority='high';
    photo.draggable=false;
    photo.style.objectPosition=(item.ordinal===4?'80%':item.ordinal===1?'78%':'81%')+' 21%';
    const full=mediaURL(item,true);
    const preview=mediaURL(item);
    if(!previous) {
      // Keep a small, usable cover on slower connections.
      photo.src=preview;
      paint(item);
      if(preview===full) return;
      const large=photo.cloneNode(false);
      large.classList.add('refined');
      large.src=full;
      try { await large.decode(); }
      catch { return; }
      if(photo.isConnected && previous===item) photo.replaceWith(large);
      return;
    }
    photo.src=full;
    try { await photo.decode(); }
    catch {
      photo.src=preview;
      try { await photo.decode(); }
      catch {
        if(request===token) at=covers.indexOf(previous);
        return;
      }
    }
    if(request!==token) return;
    byId('hero-main').replaceWith(photo);
    paint(item);
  }
  byId('hero-prev').onclick=()=>show(at-1);
  byId('hero-next').onclick=()=>show(at+1);
  byId('hero-open').onclick=screen.onclick=()=>open(previous,previous.video?state.videos:state.film);
  onSwipe(screen,d=>show(at+d));
  return () => {
    cover.hidden=state.page!=='home';
    if (!cover.hidden) {
      if (!previous) show(0);
      else paint(previous);
    }
  };
}
