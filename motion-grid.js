import { byId, icon, node, tile, frameWord } from './motion-cards.js?v=atlas-1';
import { link } from './motion-navigation.js?v=atlas-1';

export const types = {real:'Как в жизни', fantasy:'Фантастика', studio:'Арт', archive:'Первая серия'};
const fold = value => value.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const batch = 32;

export function makeIndex(catalog) {
  const groups = new Map(catalog.groups.map(group => [group.id,group]));
  const items = new Map(), originals = [], film = [];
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
      items.set(item.key,item);
      (v === source ? originals : film).push(item);
    }
  }
  film.sort((a,b)=>(a.ordinal||Infinity)-(b.ordinal||Infinity));
  const recent = film.filter(i => i.ordinal);
  const albums = Array.from(groups.values(),g=>items.get(g.coverId+':original'));
  return {groups,items,originals,film,recent,albums};
}

export function selection(state) {
  const {page,filter,term,items,groups,film,originals,recent,albums,favorites} = state;
  if (page === 'photos') {
    if (filter==='albums') return albums;
    const group = groups.get(filter);
    return group ? group.photoIds.map(id=>items.get(id+':original')) : originals;
  }
  if (page === 'saved') return [...favorites].reverse().map(key=>items.get(key)).filter(Boolean);
  if (page === 'search') {
    const words = fold(term).split(/\s+/);
    return [...originals,...film].filter(item=>words.every(w=>item.match.includes(w)));
  }
  if (page === 'film' && filter === 'new') return recent;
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
    ? [['','Все',film.length],['new','Новые',recent.length],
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
    const promoted = new Set([2,17,15,5]);
    const picks = recent.filter(item=>promoted.has(item.ordinal)).sort((a,b)=>[2,17,15,5].indexOf(a.ordinal)-[2,17,15,5].indexOf(b.ordinal));
    row('Новые кадры',[...picks,...recent.filter(item=>!picks.includes(item))],'film','new');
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
  const headingText = {photos:groups.get(filter)?.title || 'Фотографии',film:'Кинолента',
    saved:'Избранное',search:state.term.trim() ? 'Результаты' : 'Все кадры'}[page];
  root.append(heading(headingText,null,album?null:seq.length));
  if (page==='film'||page==='photos') root.append(filters(state));
  if (!seq.length) {
    const empty=node('div','empty');
    const saved=page==='saved';
    empty.innerHTML=icon(saved?'heart':'search');
    empty.append(node('h2','',saved?'Здесь будут любимые кадры':'Ничего не нашлось'),
      node('p','',saved?'Нажми на сердечко, чтобы сохранить фото в этом браузере.':'Попробуй другое название кадра или альбома.'));
    const action=node('button','pill primary',saved?'Открыть киноленту':'Сбросить поиск');
    action.dataset.page=saved?'film':'search';
    empty.append(action);
    root.append(empty);
    return;
  }
  const grid=node('div','grid');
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