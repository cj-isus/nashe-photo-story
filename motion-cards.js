export const byId = id => document.getElementById(id);
export const mediaURL = (v, full=false) => (full && v.full || v.src) + (v.revision ? '?v=' + v.revision : '');
export const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
export function node(tag, name, text) {
  const el = document.createElement(tag);
  if (name) el.className = name;
  if (text) el.textContent = text;
  return el;
}
const forms = new Intl.PluralRules('ru');
export function frameWord(count) {
  return ({one:'кадр',few:'кадра'})[forms.select(count)] || 'кадров';
}
export function sceneWord(count) {
  return ({one:'сцена',few:'сцены'})[forms.select(count)] || 'сцен';
}
export function createImage(item) {
  const img = new Image(item.width,item.height);
  if (item.preview?.length===2) {
    const [x,y]=item.preview;
    img.style.objectPosition=x+'% '+y+'%';
  }
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.draggable = false;
  img.src = mediaURL(item);
  return img;
}
export function setHeart(button, active, item) {
  button.dataset.save = item.key;
  button.setAttribute('aria-pressed', String(active));
  const title = active ? 'Убрать из избранного' : 'В избранное';
  button.title = title;
  button.setAttribute('aria-label', title + ' — ' + item.title);
}
export function tile(item, saved, album=false) {
  const card = node('article',album?'card album':item.video?'card clip':'card');
  const button = node('button','tile');
  const image = node('span','tile-image');
  if(item.ordinal && item.ordinal <= 6) image.classList.add('wide-shot');
  image.append(createImage(item));
  if(item.video) {
    const badge=node('span','runtime',item.duration);
    badge.insertAdjacentHTML('afterbegin',icon('play'));
    image.append(badge);
  }
  const label = node('span','label');
  label.append(node('strong','',album ? item.group.title : item.title),
    node('small','',album ? item.group.photoIds.length+' '+frameWord(item.group.photoIds.length) : item.subtitle));
  if (album) button.dataset.album = item.group.id;
  else button.dataset.show = item.key;
  button.append(image,label);
  card.append(button);
  if (!album) {
    const favorite = node('button','save');
    favorite.innerHTML = icon('heart');
    setHeart(favorite, saved.has(item.key), item);
    card.append(favorite);
  }
  return card;
}