import { byId, icon, node, tile, frameWord } from './motion-cards.js?v=atlas-7';
import { link } from './motion-navigation.js?v=atlas-7';

export const types = {real:'Как в жизни', fantasy:'Фантастика', studio:'Арт', archive:'Первая серия'};
const fold = value => value.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const batch = 32;

export function makeIndex(catalog) {
  const groups = new Map(catalog.groups.map(group => [group.id,group]));
  const items = new Map(), originals = [], film = [];
  const topicIndex = new Map();
  for (const {label,keywords,ids,keys} of catalog.topics || []) {
    const terms=fold(label+' '+keywords);
    for (const id of [...ids,...(keys||[])]) topicIndex.set(id, (topicIndex.get(id)||'')+' '+terms);
  }
  for (const p of catalog.photos) {
    const group = groups.get(p.groupId);
    const number = group.photoIds.indexOf(p.id) + 1;
    const source = { ...p.original,id:'original',title:group.title,subtitle:'Фото '+number+' из '+group.photoIds.length };
    for (const v of [source,...p.variants]) {
      const item = { ...v, group, photoId:p.id, key:p.id+':'+v.id };
      if (v !== source) {
        item.title = v.title || v.label;
        item.type = v.type || 'archive';
        item.subtitle = types[item.type];
      }
      item.match = fold(item.title+' '+item.subtitle+' '+(v===source ? 'фотографии снимки' : 'кинолента сцена'));
      item.preview = catalog.framing?.[item.key];
      item.match += topicIndex.get(item.ordinal || item.key) || '';
      items.set(item.key,item);
      (v === source ? originals : film).push(item);
    }
  }
  film.sort((a,b)=>(a.ordinal||Infinity)-(b.ordinal||Infinity));
  const recent = film.filter(i => i.ordinal);
  const albums = Array.from(groups.values(),g=>items.get(g.coverId+':original'));
  const premieres = recent.filter(item=>item.ordinal>236);
  const sceneById=id=>typeof id==='string'?items.get(id):recent.find(item=>item.ordinal===id);
  const videos = (catalog.videos || []).map(meta=>{
    const still = sceneById(meta.poster);
    const seconds = Math.round(meta.seconds);
    const duration = Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    const clip = {...still, id:meta.id, key:'video:'+meta.id, title:meta.title, subtitle:meta.genre,
      match:fold([meta.title,meta.genre,meta.description,'видео ролик фильм клип'].join(' ')),
      video:meta.src+(meta.revision&&location.protocol!=='file:'?'?v='+meta.revision:''),
      posterKey:still.key, duration, seconds:meta.seconds, fps:meta.fps||30,
      description:meta.description, stills:[], cuts:meta.cuts||[] };
    items.set(clip.key,clip);
    for (const n of meta.scenes || [meta.poster]) {
      const image=sceneById(n);
      if(image) {
        image.videoKey=clip.key;
        clip.stills.push(image);
        clip.match += ' '+fold(image.title)+' '+(topicIndex.get(n)||'');
        image.match += ' '+fold(clip.title);
      }
    }
    return clip;
  });
  return {groups,items,originals,film,recent,albums,videos,premieres};
}

export function selection(state) {
  const {page,filter,term,items,groups,film,originals,recent,albums,favorites} = state;
  if (page === 'photos') {
    if (filter==='albums') return albums;
    const group = groups.get(filter);
    return group ? group.photoIds.map(id=>items.get(id+':original')) : originals;
  }
  if (page === 'videos') return state.videos;
  if (page === 'saved') return [...favorites].reverse().map(key=>items.get(key)).filter(Boolean);
  if (page === 'search') {
    const text=fold(term);
    const all=[...originals,...film,...state.videos];
    if(!text) return all;
    const words=text.split(/\s+/);
    const results=all.filter(item=>words.every(w=>item.match.includes(w)));
    const rank=item=>fold(item.title).includes(text) ? 0 : 1;
    return results.sort((a,b)=>rank(a)-rank(b));
  }
  if (page === 'film' && filter === 'new') return [...state.premieres,...recent.filter(item=>item.ordinal<=236)];
  if (page === 'film' && filter === 'latest') return state.premieres;
  if (page === 'film' && Object.hasOwn(types,filter)) return film.filter(item=>item.type===filter);
  return film;
}

function heading(title, target, count, filter='', section=false) {
  const el = node('div','heading');
  el.append(node(section?'h2':'h1','',title));
  if (target) {
    const more = node('a','all','Все '+count);
    more.href = link(target,filter);
    more.dataset.page = target;
    more.dataset.filter = filter;
    more.insertAdjacentHTML('beforeend',icon('arrow'));
    el.append(more);
  } else if (count != null) {
    el.append(node('span','total',count+' '+frameWord(count)));
  }
  return el;
}

function filters(state) {
  const el = node('div','filters');
  const {page,filter,film,albums,originals,recent} = state;
  const options = page==='film'
    ? [['','Все',film.length],['latest','Премьеры',state.premieres.length],['new','Все новые',recent.length],
      ...Object.entries(types).map(([k,name])=>[k,name,film.filter(x=>x.type===k).length])]
    : [['','Все фото',originals.length],['albums','Альбомы',albums.length]];
  for (const [id,label,count] of options) {
    if (!count) continue;
    const button = node('button','',label);
    button.append(node('span','',String(count)));
    button.setAttribute('aria-pressed',String(filter === id));
    button.dataset.page = page;
    button.dataset.filter = id;
    el.append(button);
    if(filter===id && id) requestAnimationFrame(()=>{
      if(!el.isConnected || el.scrollWidth<=el.clientWidth) return;
      el.scrollLeft=button.offsetLeft-el.offsetLeft-(el.clientWidth-button.offsetWidth)/2;
    });
  }
  return el;
}

export function renderGrid(state, limit=batch) {
  const {page,filter,film,groups,recent,albums,originals,favorites} = state;
  const root = byId('collections');
  root.replaceChildren();
  byId('search-box').hidden = page!=='search';
  if (byId('query').value!==state.term) byId('query').value=state.term;
  if (page === 'home') {
    const row = (title, items, target, filter, album=false) => {
      if (!items.length) return;
      const section=node('section','collection');
      const grid=node('div','row');
      grid.append(...items.slice(0,4).map(item=>tile(item,favorites,album)));
      section.append(heading(title,target,items.length,filter,true),grid);
      root.append(section);
    };
    const fresh=state.premieres.length ? state.premieres : recent;
    const promoted=state.premieres.length ? [238,240,242,245] : [2,17,15,5];
    const picks=promoted.map(n=>fresh.find(item=>item.ordinal===n)).filter(Boolean);
    row('Новые сцены',[...picks,...fresh.filter(item=>!picks.includes(item))],'film',state.premieres.length ? 'latest' : 'new');
    if(state.videos.length>1) row('Видео',state.videos,'videos','');
    row('Наши альбомы',albums,'photos','albums',true);
    for (const type of ['real','fantasy','studio','archive']) {
      const list=film.filter(item=>item.type===type);
      const used=item=>picks.includes(item)||item.ordinal===1;
      row(types[type],[...list.filter(i=>!used(i)),...list.filter(used)],'film',type);
    }
    return;
  }
  const seq = selection(state);
  const album = page==='photos' && filter==='albums';
  const headingText = {photos:groups.get(filter)?.title || 'Фотографии',film:'Сцены',videos:'Видео',
    saved:'Избранное',search:state.term.trim() ? 'Результаты' : 'Все кадры'}[page];
  const header=heading(headingText,null,album?null:seq.length);
  if(page==='videos') {
    const total = Math.round(seq.reduce((sum,m)=>sum+m.seconds,0));
    const length = Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
    header.classList.add('film-heading');
    const count=header.querySelector('.total');
    count.textContent=String(seq.length);
    header.querySelector('h1').append(' ',count);
    if(seq.length>1) {
      const start=node('button','pill');
      start.id='watch-all';
      start.innerHTML=icon('play')+'Смотреть все <span>'+length+'</span>';
      header.append(start);
    }
  }
  root.append(header);
  if (page==='film'||page==='photos') root.append(filters(state));
  if (page==='search' && !state.term.trim() && state.catalog.topics?.length) {
    const topics=node('div','filters topics');
    topics.setAttribute('role','group');
    topics.setAttribute('aria-label','Популярные темы');
    for (const label of ['Море','Космос','Магия','Зима','Музыка','Спорт','В дороге','Мастерская']) {
      if (!state.catalog.topics.some(t=>t.label===label)) continue;
      const button=node('button','',label);
      button.dataset.topic=label;
      topics.append(button);
    }
    root.append(topics);
  }
  if (!seq.length) {
    const empty=node('div','empty');
    const saved=page==='saved';
    empty.innerHTML=icon(saved?'heart':'search');
    empty.append(node('h2','',saved?'Здесь будут любимые кадры':'Ничего не нашлось'),
      node('p','',saved?(state.videos.length?'Нажми на сердечко, чтобы сохранить фото или видео в этом браузере.':'Нажми на сердечко, чтобы сохранить фото или сцену в этом браузере.'):'Попробуй другое название или тему, например «Море».'));
    const action=node('button','pill primary',saved?'Смотреть сцены':'Сбросить поиск');
    action.dataset.page=saved?'film':'search';
    empty.append(action);
    root.append(empty);
    return;
  }
  const grid=node('div',page==='videos'?'grid videos':'grid');
  const more=node('button','pill glass more');
  let shown=0;
  function show(n) {
    const slice=seq.slice(shown,shown+n);
    grid.append(...slice.map(item=>tile(item,favorites,album)));
    shown+=slice.length;
    state.shown=shown;
    more.hidden=shown>=seq.length;
    more.textContent='Показать ещё '+Math.min(batch,seq.length-shown);
  }
  more.onclick=()=>{
    const first=shown;
    show(batch);
    if(document.activeElement===more || more.hidden) grid.children[first]?.querySelector('button').focus({preventScroll:true});
  };
  root.append(grid,more);
  show(Math.max(limit,batch));
}
