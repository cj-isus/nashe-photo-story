import { createLikeBurst } from './like-burst.js?v=1';
import { route, link, onSwipe, setupZoom } from './motion-navigation.js?v=atlas-7';
import { byId, icon, node, mediaURL, createImage, setHeart, sceneWord } from './motion-cards.js?v=atlas-7';
import { makeIndex, selection, renderGrid } from './motion-grid.js?v=atlas-7';
import { mountSpotlights } from './spotlight.js?v=atlas-7';

(() => {
  'use strict';
  const state={ favorites:new Set(), page:'', sequence:[], index:0, compare:false, loading:false };
  const dialog=byId('photo-viewer');
  const favorite=byId('viewer-favorite');
  const like=createLikeBurst(favorite);
  const retry=byId('retry-load');
  const query=byId('query');
  const play=byId('viewer-play');
  const video=byId('viewer-video');
  const startMovie=byId('viewer-start');
  const through=byId('play-through');
  const repeat=byId('loop-video');
  let playingAll=false, filmReturn=null;
  function setRepeat(active) {
    video.loop=active;
    repeat.setAttribute('aria-pressed',String(active));
    repeat.title=active?'Остановиться после повтора':'Повторять это видео';
    if(active) setThrough(false);
  }
  const steps=byId('frame-steps');
  const stepBack=byId('frame-back');
  const stepForward=byId('frame-forward');
  const frameNumber=byId('frame-number');
  function framePosition() {
    if(!current()?.video || video.error || !video.readyState || !Number.isFinite(video.duration)) return;
    const rate=current().fps;
    const count=Math.max(1,Math.round(rate*video.duration));
    const index=Math.min(count-1,Math.floor(video.currentTime*rate+1e-5));
    return {rate,count,index};
  }
  function showFrameSteps() {
    const frame=video.paused&&!video.ended&&!video.hidden&&dialog.open&&framePosition();
    steps.hidden=!frame;
    if(!frame) return;
    const {index,count}=frame;
    frameNumber.replaceChildren(String(index+1),node('span','',' / '+count));
    frameNumber.setAttribute('aria-label','Кадр '+(index+1)+' из '+count);
    stepBack.setAttribute('aria-disabled',String(index===0));
    stepForward.setAttribute('aria-disabled',String(index===count-1));
  }
  function stepFrame(direction) {
    const frame=framePosition();
    if(!frame) return;
    video.pause();
    const {index,count,rate}=frame;
    const next=Math.max(0,Math.min(count-1,index+direction));
    if(next!==index || video.ended) video.currentTime=(next+.2)/rate;
    showFrameSteps();
  }
  function setThrough(active) {
    if(active) setRepeat(false);
    playingAll=active;
    through.setAttribute('aria-pressed',String(active));
    through.title=active?'Остановиться после этого ролика':'Перейти к следующему ролику после просмотра';
    through.innerHTML=icon(active?'check':'play')+'Все подряд';
  }
  const relatedFilm=byId('viewer-film');
  const compare=byId('viewer-compare');
  const switcher=byId('viewer-variants');
  const zoom=setupZoom(dialog,byId('viewer-zoom'),pause,icon);
  let previousList=null;
  const savedKey='our-little-album:favorites:v1';
  const current=()=>state.sequence[state.index];
  let notifyTimer, slideTimer, hero, lastFocus, autoplay=false;
  let persistent=true;
  const savedIds=()=>{
    try {
      const value=JSON.parse(localStorage.getItem(savedKey)||'[]');
      return new Set(Array.isArray(value)?value.filter(k=>state.items.has(k)):[]);
    } catch {return new Set();}
  };

  function notify(message,sticky=false) {
    clearTimeout(notifyTimer);
    const el=byId(dialog.open?'viewer-status':'message');
    el.textContent=message;
    if(!sticky) notifyTimer=setTimeout(()=>{el.textContent='';},2000);
  }

  function syncSaved(animate=false) {
    byId('saved-dot').hidden=!state.favorites.size;
    for(const button of document.querySelectorAll('[data-save]')) {
      const key=button.dataset.save;
      const item=state.items.get(key);
      if (item) setHeart(button,state.favorites.has(key),item);
    }
    if (dialog.open) like(state.favorites.has(current().key),animate);
    else if (state.page==='saved') renderGrid(state,state.shown);
  }
  function toggle(key) {
    const active=state.favorites.has(key);
    if(active) state.favorites.delete(key);
    else state.favorites.add(key);
    try { localStorage.setItem(savedKey, JSON.stringify([...state.favorites])); }
    catch {persistent=false;}
    syncSaved(true);
    notify(persistent ? active ? 'Убрано из избранного' : 'В избранном' : 'Избранное доступно только до закрытия страницы');
  }

  function scrollHeader() {
    byId('header').classList.toggle('solid',state.page!=='home'||scrollY>35);
  }
  function bookmark() {
    if(!dialog.open) history.replaceState({ ...history.state,y:scrollY, shown:state.shown },'');
  }
  function page(page,filter='',term='',replace=false) {
    if(!replace) bookmark();
    history[replace?'replaceState':'pushState']({returnPage:page==='search'&&state.page!=='search'},'',link(page,filter,term));
    restore();
    if(page==='search') query.focus({preventScroll:true});
  }
  function selectList(item) {
    if(item.video) {
      if(state.page==='saved'||state.page==='search') {
        const clips=selection(state).filter(i=>i.video);
        if(clips.includes(item)) return clips;
      }
      return state.videos;
    }
    const list=selection(state);
    if(state.page!=='home' && !(state.page==='photos'&&state.filter==='albums') && list.includes(item)) return list.filter(v=>!v.video);
    return item.id==='original' ? item.group.photoIds.map(id=>state.items.get(id+':original')) : state.film;
  }

  let pendingGrid=false;
  function restore() {
    const routeState=route();
    const missingMovie=routeState.video!==null && !state.items.has('video:'+routeState.video);
    if(missingMovie || (routeState.page==='videos' && state.videos.length<=1)) {
      const onlyFilm=!missingMovie && state.videos.length===1 ? state.videos[0] : null;
      history.replaceState({y:0},'',link('home','','',onlyFilm));
    }
    const {page,filter,term,photo,scene,video:movie}=route();
    const item=state.items.get('video:'+movie)||state.items.get(photo+':'+scene)||state.items.get(photo+':original');
    const changed=page!==state.page||filter!==state.filter||term!==state.term;
    if(dialog.open && !item) {
      pause();
      zoom.reset();
      previousList=null;
      filmReturn=null;
      clearVideo();
      setThrough(false);
      dialog.close();
      document.documentElement.classList.remove('viewer-open');
      byId('viewer-image').removeAttribute('src');
      byId('compare-image').removeAttribute('src');
      state.sequence=[];
      byId('viewer-status').textContent='';
    }
    if(changed || (!item && (page==='saved'||pendingGrid))) {
      Object.assign(state,{page,filter,term,shown:0});
      document.querySelectorAll('nav a').forEach(el=>{
        if(el.dataset.page===page) el.setAttribute('aria-current','page');
        else el.removeAttribute('aria-current');
      });
      byId('find').setAttribute('aria-pressed',String(page==='search'));
      // A shared link opens straight into the viewer. Load the underlying
      // collection only once it becomes visible.
      pendingGrid=Boolean(item);
      if(!pendingGrid) {
        hero();
        renderGrid(state,history.state?.shown);
      }
    }
    if(item) {
      if(!dialog.open || current()!==item) open(item,selectList(item),false);
    } else {
      const y=history.state?.y||0;
      if(lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
      lastFocus=null;
      window.scrollTo(0,y);
    }
    scrollHeader();
  }

  function open(item,sequence=selectList(item),push=true) {
    if(!item) return;
    if(!dialog.open) {
      lastFocus=document.activeElement;
      if(push) bookmark();
      state.compare=false;
      document.documentElement.classList.add('viewer-open');
      dialog.showModal();
      byId('viewer-close').focus({preventScroll:true});
    }
    previousList=null;
    filmReturn=null;
    state.sequence=sequence;
    state.index=Math.max(0,sequence.indexOf(item));
    if(push) history.pushState({viewer:true},'',link(state.page,state.filter,state.term,item));
    renderViewer(push);
  }
  function close() {
    pause();
    if(history.state?.viewer) history.back();
    else {
      history.replaceState({},'',link(state.page,state.filter,state.term));
      restore();
    }
  }
  function navigate(delta,startVideo=true) {
    const count=state.sequence.length;
    state.index=(state.index+delta+count)%count;
    history.replaceState(history.state,'',link(state.page,state.filter,state.term,current()));
    renderViewer(startVideo);
  }
  function showRelated() {
    pause();
    const item=current();
    const original=state.items.get(item.photoId+':original');
    const versions=state.film.filter(v=>v.photoId===item.photoId);
    if(previousList) {
      state.sequence=previousList.sequence;
      state.index=previousList.index;
      previousList=null;
      navigate(0);
    } else {
      previousList={sequence:state.sequence,index:state.index};
      state.sequence=[original,...versions];
      state.index=state.sequence.indexOf(item);
      navigate(1);
    }
  }
  function thumbnails() {
    const seq=state.sequence;
    const thumbs=byId('viewer-thumbs');
    const at=state.index;
    thumbs.hidden=seq.length<2;
    if(thumbs.hidden) {
      thumbs.replaceChildren();
      return;
    }
    const size=current().video?10:9;
    const left=Math.max(0,Math.min(seq.length-size,at-Math.floor(size/2)));
    thumbs.replaceChildren(...seq.slice(left,left+size).map((v,n)=>{
      const button=node('button');
      button.setAttribute('aria-label',v.title+' — '+v.subtitle);
      if(left+n===at) button.setAttribute('aria-current','true');
      const preview=createImage(v);
      preview.fetchPriority='low';
      button.append(preview);
      button.onclick=()=>navigate(left+n-at);
      return button;
    }));
    const selected=thumbs.querySelector('[aria-current]');
    if(selected) thumbs.scrollLeft=selected.offsetLeft+selected.offsetWidth/2-thumbs.clientWidth/2;
  }
  function schedule() {
    clearTimeout(slideTimer);
    if(autoplay && dialog.open) slideTimer=setTimeout(()=>navigate(1),4500);
  }
  function pause() {
    autoplay=false;
    clearTimeout(slideTimer);
    play.innerHTML=icon('play')+'Слайд-шоу';
    play.setAttribute('aria-pressed','false');
  }
  function renderComparison() {
    const item=current();
    const available=item.id!=='original';
    if(!available) state.compare=false;
    compare.hidden=!available;
    compare.setAttribute('aria-pressed',String(state.compare));
    byId('viewer-original').hidden=!state.compare;
    dialog.classList.toggle('is-comparing',state.compare);
    if(!state.compare) return;
    const source=state.items.get((item.referenceId||item.photoId)+':original');
    const img=byId('compare-image');
    img.alt=source.title;
    img.src=mediaURL(source,true);
    img.onerror=()=>notify('Не удалось загрузить фото',true);
  }
  function showStart(label, duration='') {
    startMovie.innerHTML=icon('play');
    startMovie.append(label);
    if(duration) startMovie.append(node('span','',duration));
    startMovie.hidden=false;
  }
  function playMovie() {
    const item=current();
    startMovie.hidden=true;
    if(video.error) {
      byId('viewer-status').textContent='';
      video.load();
    }
    video.play().catch(error=>{
      if(error.name!=='AbortError'&&current()===item&&!video.error&&video.paused) {
        showStart('Смотреть',item.duration);
      }
    });
  }
  function clearVideo() {
    steps.hidden=true;
    startMovie.hidden=true;
    video.onloadedmetadata=null;
    setRepeat(false);
    if(video.hasAttribute('src')) {
      video.pause();
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.load();
    }
    video.hidden=true;
    dialog.classList.remove('has-video');
  }
  function renderViewer(startVideo=false) {
    const item=current();
    clearVideo();
    const isMovie=!!item.video;
    if(isMovie) zoom.show(item);
    const isPhoto=item.id==='original';
    byId('viewer-prev').setAttribute('aria-label', isMovie?'Предыдущее видео':'Предыдущий кадр');
    byId('viewer-next').setAttribute('aria-label', isMovie?'Следующее видео':'Следующий кадр');
    const picture=byId('picture');
    picture.hidden=isMovie;
    if(!isMovie) setThrough(false);
    repeat.hidden=!isMovie;
    through.hidden=!isMovie||state.sequence.length<2;
    if(isMovie) setThrough(playingAll);
    compare.hidden=isMovie;
    relatedFilm.hidden=!(item.videoKey||isMovie);
    const backToFilm=!isMovie && filmReturn!==null && filmReturn.clip.key===item.videoKey;
    relatedFilm.innerHTML=isMovie ? icon('photo')+(item.stills.length===1?'Исходное фото':'Открыть кадр')
      : icon('play')+(backToFilm&&filmReturn.time?'Продолжить':'Смотреть видео');
    relatedFilm.onclick=()=>{
      pause();
      previousList=null;
      if(isMovie) {
        const cuts=item.cuts;
        filmReturn={clip:item, list:state.sequence, time:video.ended?0:video.currentTime,
          through:playingAll, repeat:video.loop};
        const shown=video.currentTime>0 && video.readyState>=2;
        state.sequence=item.stills;
        state.index=shown?cuts.filter(t=>video.currentTime>=t).length:Math.max(0,item.stills.findIndex(x=>x.key===item.posterKey));
        state.index=Math.min(state.index,state.sequence.length-1);
      } else {
        if(!backToFilm) filmReturn=null;
        state.sequence=backToFilm?filmReturn.list:state.videos;
        state.index=state.sequence.indexOf(state.items.get(item.videoKey));
      }
      navigate(0);
    };
    const seq=state.sequence;
    const one=seq.length<2;
    const versions=state.film.filter(v=>v.photoId===item.photoId);
    const related=!!previousList;
    const kind=isMovie?'Видео':isPhoto?'Фотографии':'Сцены · '+item.subtitle;
    byId('viewer-count').textContent=one?(isMovie?'Видео · '+item.duration:'Фото'):kind+'   /   '+(state.index+1)+' из '+seq.length;
    byId('viewer-title').textContent=item.title;
    byId('viewer-prev').hidden=byId('viewer-next').hidden=one;
    play.hidden=one||isMovie;
    if(one||isMovie) pause();
    switcher.hidden=isMovie||!versions.length;
    switcher.innerHTML=icon(related?'left':'stars')+(related?'Назад':'Версии · '+versions.length);
    setHeart(favorite,state.favorites.has(item.key),item);
    like(state.favorites.has(item.key));
    byId('viewer-download').href=item.video||mediaURL(item,true);
    byId('viewer-download').download=isMovie ? item.title+'.mp4' : item.title+' — '+item.photoId+'-'+item.id+'.webp';
    byId('viewer-copy').hidden=location.protocol==='file:';
    byId('viewer-status').textContent='';
    byId('message').textContent='';
    clearTimeout(slideTimer);
    if(isMovie) {
      state.compare=false;
      byId('viewer-original').hidden=true;
      dialog.classList.remove('is-comparing');
      dialog.classList.add('has-video');
      byId('viewer-image').removeAttribute('src');
      picture.setAttribute('aria-busy','false');
      video.hidden=false;
      video.setAttribute('aria-label',item.title+'. '+item.description);
      video.poster=mediaURL(item,true);
      if(filmReturn?.clip===item) {
        const saved=filmReturn;
        filmReturn=null;
        setRepeat(saved.repeat);
        setThrough(saved.through);
        if(saved.time>0) video.onloadedmetadata=()=>{
          if(current()===item && Number.isFinite(video.duration)) {
            video.currentTime=Math.min(saved.time,Math.max(0,video.duration-1/item.fps));
          }
        };
      }
      video.src=item.video;
      if(startVideo) playMovie();
      else showStart('Смотреть',item.duration);
      thumbnails();
      return;
    }
    const next=new Image(item.width,item.height);
    next.id='viewer-image';
    next.draggable=false;
    next.decoding='async';
    next.fetchPriority='high';
    next.alt=item.title+' — '+item.subtitle;
    byId('viewer-image').replaceWith(next);
    picture.setAttribute('aria-busy','true');
    next.onload=()=>{
      if(!next.isConnected || !dialog.open) return;
      picture.setAttribute('aria-busy','false');
      schedule();
    };
    next.onerror=()=>{
      if(!next.isConnected || !dialog.open) return;
      if(next.getAttribute('src')!==mediaURL(item)) { next.src=mediaURL(item); return; }
      picture.setAttribute('aria-busy','false');
      notify('Не удалось открыть кадр',true);
      pause();
    };
    next.src=mediaURL(item,true);
    renderComparison();
    zoom.show(item);
    thumbnails();
  }

  function bind() {
    document.addEventListener('click',e=>{
      const target=e.target.closest('button,a');
      if(!target||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey) return;
      const data=target.dataset;
      if(data.topic) {
        query.value=data.topic;
        query.dispatchEvent(new Event('input',{bubbles:true}));
        if(!e.detail) query.focus({preventScroll:true});
      } else if(target.id==='watch-all') {
        setThrough(true);
        open(state.videos[0],state.videos);
      } else if(data.page) {
        e.preventDefault();
        if(data.page==='videos' && state.videos.length===1) open(state.videos[0],state.videos);
        else page(data.page,data.filter||'');
      } else if(data.album) page('photos',data.album);
      else if(data.save) toggle(data.save);
      else if(data.show) {
        const item=state.items.get(data.show);
        const row=target.closest('.collection');
        const source=row?.querySelector('a.all');
        if(state.page==='home' && source?.dataset.page==='film') {
          const subset=selection({...state,page:'film',filter:source.dataset.filter||''});
          if(subset.includes(item)) {
            const visible=Array.from(row.querySelectorAll('button.tile[data-show]'),button=>state.items.get(button.dataset.show));
            open(item,[...visible,...subset.filter(v=>!visible.includes(v))]);
            return;
          }
        }
        open(item);
      }
    });
    byId('find').onclick=()=>state.page==='search'?exitSearch():page('search');
    byId('cancel').onclick=exitSearch;
    function exitSearch() {
      if(history.state?.returnPage) history.back();
      else page('home','','',true);
    }
    query.oninput=()=>{
      state.term=query.value;
      history.replaceState(history.state,'',link('search','',query.value));
      renderGrid(state);
      window.scrollTo(0,0);
    };
    byId('top').onclick=()=>window.scrollTo(0,0);
    byId('shuffle-photo').onclick=()=>{
      const list=state.page==='home'||(state.page==='photos'&&state.filter==='albums') ? [...state.originals,...state.film] : selection(state);
      if(!list.length) return notify('Здесь пока нет кадров');
      const pick=list[Math.floor(Math.random()*list.length)];
      open(pick,list.filter(v=>!!v.video===!!pick.video));
    };
    byId('viewer-close').onclick=close;
    dialog.oncancel=e=>{e.preventDefault();if(zoom.active()) zoom.reset();else close();};
    byId('viewer-prev').onclick=()=>navigate(-1);
    byId('viewer-next').onclick=()=>navigate(1);
    byId('viewer-copy').onclick=async()=>{
      try {
        const url=new URL(link('home','','',current()),location.href);
        await navigator.clipboard.writeText(url.href);
        notify('Ссылка скопирована');
      } catch { notify('Скопируй ссылку из адресной строки'); }
    };
    play.onclick=()=>{
      if(autoplay) return pause();
      zoom.reset();
      autoplay=true;
      play.innerHTML=icon('pause')+'Пауза';
      play.setAttribute('aria-pressed','true');
      if(byId('viewer-image').naturalWidth) schedule();
    };
    compare.onclick=()=>{pause();state.compare=!state.compare;renderComparison();zoom.show(current(),true);};
    switcher.onclick=showRelated;
    startMovie.onclick=()=>{
      video.focus({preventScroll:true});
      playMovie();
    };
    stepBack.onclick=()=>stepFrame(-1);
    stepForward.onclick=()=>stepFrame(1);
    video.onplay=()=>{startMovie.hidden=true;steps.hidden=true;};
    video.onpause=showFrameSteps;
    video.onseeked=showFrameSteps;
    video.onseeking=()=>{if(!video.ended) startMovie.hidden=true;};
    repeat.onclick=()=>{
      setRepeat(!video.loop);
      if(video.loop && video.ended) playMovie();
    };
    through.onclick=()=>{
      setThrough(!playingAll);
      if(playingAll&&video.paused) {
        if(video.ended) navigate(1);
        else playMovie();
      }
    };
    video.onended=()=>{
      steps.hidden=true;
      if(!dialog.open || !current()?.video || !video.ended) return;
      if(playingAll && !document.hidden && state.index<state.sequence.length-1) {
        navigate(1);
        return;
      }
      if(playingAll && state.index===state.sequence.length-1) {
        setThrough(false);
        notify('Все видео просмотрены');
      }
      showStart('Ещё раз');
    };
    video.onerror=()=>{
      steps.hidden=true;
      if(current()?.video&&video.hasAttribute('src')&&video.error) {
        setThrough(false);
        showStart('Загрузить снова');
        notify('Видео не загрузилось. Можно повторить или скачать файл.',true);
      }
    };
    onSwipe(dialog.querySelector('.viewer-media'),d=>{if(state.sequence.length>1&&!current()?.video) navigate(d);});
    window.addEventListener('keydown',e=>{
      if(dialog.open) {
        if(!current()?.video && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if(e.key==='+' || e.key==='=') {e.preventDefault();zoom.enlarge();return;}
          if(e.key==='-' || e.key==='0') {e.preventDefault();zoom.reset();return;}
        }
        if(current()?.video && !e.ctrlKey && !e.altKey && !e.metaKey && ['Comma','Period'].includes(e.code)) {
          e.preventDefault();
          stepFrame(e.code==='Period'?1:-1);
          return;
        }
        if(e.target!==video && ['ArrowLeft','ArrowRight'].includes(e.key)) {
          e.preventDefault();
          const direction=e.key==='ArrowRight'?1:-1;
          if(steps.contains(e.target)||current()?.video&&state.sequence.length===1) stepFrame(direction);
          else if(state.sequence.length>1) navigate(direction);
        }
      } else if(e.key==='Escape' && state.page==='search') exitSearch();
    });
    window.addEventListener('scroll',scrollHeader,{passive:true});
    window.addEventListener('popstate',restore);
    window.addEventListener('storage',e=>{
      if(e.key===savedKey) {state.favorites=savedIds();syncSaved();}
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden) {pause();video.pause();}});
  }

  function validateCatalog(catalog) {
    if(!catalog?.photos?.length||!catalog.groups?.length) throw Error('Empty catalog');
    const ids=new Set();
    for(const photo of catalog.photos) {
      if(!photo.id||ids.has(photo.id)||!photo.original?.src||!Array.isArray(photo.variants)||photo.variants.some(v=>!v.id||!v.src)) throw Error('Invalid photo');
      ids.add(photo.id);
    }
    const grouped=new Set();
    for(const group of catalog.groups) {
      if(!group.id||!group.photoIds?.length||group.photoIds.some(id=>!ids.has(id))) throw Error('Invalid group');
      group.photoIds.forEach(id=>grouped.add(id));
    }
    if(grouped.size!==ids.size) throw Error('Ungrouped photo');
    for (const p of catalog.photos) {
      if(p.variants.some(v=>v.referenceId && !ids.has(v.referenceId))) throw Error('Unknown reference');
    }
    const ordinals=new Set(catalog.photos.flatMap(p=>p.variants.map(v=>v.ordinal).filter(Boolean)));
    for(const photo of catalog.photos) ordinals.add(photo.id+':original');
    const videos=new Set();
    for(const video of catalog.videos||[]) {
      if(!video.id||videos.has(video.id)||!video.src||!video.seconds||!video.scenes?.includes(video.poster)||
         !video.scenes.every(id=>ordinals.has(id))) throw Error('Invalid video');
      videos.add(video.id);
    }
    return catalog;
  }
  Object.defineProperty(window,'__albumDiagnostics',{get:()=>({
    loaded:!!state.catalog,counts:state.catalog?.counts,filter:state.filter,
    photos:state.catalog?.photos.map(p=>({id:p.id,groupId:p.groupId,versions:['original',...p.variants.map(v=>v.id)]})),
    hero:state.hero&&{photoId:state.hero.photoId,version:state.hero.id},
    selected:dialog.open&&current()?{photoId:current().photoId,version:current().id,index:state.index,total:state.sequence.length}:null
  })});

  async function loadCatalog() {
    if(state.loading) return;
    state.loading=true;
    retry.hidden=true;
    byId('site-status').textContent='Загружаем альбом…';
    try {
      const response = await fetch('./catalog.json?v=atlas-7',{cache:'no-store'});
      if(!response.ok) throw Error('Catalog HTTP '+response.status);
      state.catalog = validateCatalog(await response.json());
      Object.assign(state,makeIndex(state.catalog));
      state.favorites=savedIds();
      const movieLink=document.querySelector('nav [data-page=videos]');
      movieLink.hidden=!state.videos.length;
      if(state.videos.length===1) movieLink.href=link('home','','',state.videos[0]);
      byId('query').placeholder=state.videos.length?'Фото, сцена или видео':'Фото или сцена';
      const n=state.originals.length;
      byId('totals').textContent=n+' фото · '+state.film.length+' '+sceneWord(state.film.length)+(state.videos.length ? ' · '+state.videos.length+' видео' : '');
      hero=mountSpotlights(state,open);
      history.scrollRestoration='manual';
      restore();
      bind();
      syncSaved();
      byId('site-status').textContent='';
      document.documentElement.classList.add('album-ready');
      window.dispatchEvent(new CustomEvent('album:ready',{detail:window.__albumDiagnostics}));
    } catch (error) {
      console.error(error);
      byId('site-status').textContent='Фотографии пока не загрузились.';
      retry.hidden=false;
    } finally { state.loading=false; }
  }
  retry.onclick=loadCatalog;
  loadCatalog();
})();
