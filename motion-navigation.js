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

// Transform only the displayed image. Keep the two comparison panes independent.
export function setupZoom(dialog, control, pause, icon) {
  const panes = [...dialog.querySelectorAll('.viewer-media figure')].map(figure=>({
    figure, x:0, y:0, scale:1, drag:null, moved:false, tap:null
  }));
  let item;
  function paint(pane, center=false) {
    const {figure,scale}=pane;
    const image=figure.querySelector('img');
    if(scale===1) {
      image.style.removeProperty('transform');
      return;
    }
    const w=figure.clientWidth, h=figure.clientHeight;
    if(!w||!h||!image.naturalWidth) return;
    const ratio = Math.min(w/image.naturalWidth,h/image.naturalHeight);
    const drawnW=image.naturalWidth*ratio, drawnH=image.naturalHeight*ratio;
    const limitX=Math.max(0,(drawnW*scale-w)/2), limitY=Math.max(0,(drawnH*scale-h)/2);
    if(center) {
      const wide=figure.id==='picture' && item.ordinal && item.ordinal<=6;
      pane.x=wide ? -.215*drawnW*scale : 0;
      pane.y=(drawnH>drawnW ? .145 : .105)*drawnH*scale;
    }
    pane.x=Math.max(-limitX,Math.min(limitX,pane.x));
    pane.y=Math.max(-limitY,Math.min(limitY,pane.y));
    image.style.transform='translate3d('+pane.x+'px,'+pane.y+'px,0) scale('+scale+')';
  }
  function update() {
    const active=panes.some(p=>p.scale>1);
    control.setAttribute('aria-pressed',String(active));
    const label=active?'Показать целиком':dialog.classList.contains('is-comparing')?'Увеличить оба кадра':'Увеличить кадр';
    control.setAttribute('aria-label',label);
    control.title=label;
    control.innerHTML=icon(active?'shrink':'expand');
    for(const pane of panes) {
      const enabled=pane.scale>1;
      const figure=pane.figure;
      figure.classList.toggle('zoomed',enabled);
      if(enabled) {
        figure.tabIndex=0;
        figure.setAttribute('aria-label',(figure.id==='picture'?'Кадр':'Фото для сравнения')+'. Перемещайте изображение стрелками или перетаскивайте.');
      } else {
        figure.removeAttribute('tabindex');
        figure.removeAttribute('aria-label');
        figure.classList.remove('dragging');
      }
    }
  }
  function set(pane, scale, point) {
    pane.scale=scale;
    pane.drag=pane.tap=null;
    pane.x=pane.y=0;
    if(scale>1 && point) {
      const bounds=pane.figure.getBoundingClientRect();
      pane.x=(bounds.x+bounds.width/2-point.x)*scale;
      pane.y=(bounds.y+bounds.height/2-point.y)*scale;
    }
    paint(pane,!point);
  }
  function reset() {
    for(const pane of panes) set(pane,1);
    update();
  }
  function enlarge() {
    pause();
    for(const pane of panes) if(!pane.figure.hidden) set(pane,2.25);
    update();
  }
  function toggleAt(pane, point) {
    pause();
    set(pane,pane.scale>1?1:2.5,point);
    update();
  }
  const size=new ResizeObserver(entries=>{
    for(const entry of entries) {
      const pane=panes.find(p=>p.figure===entry.target);
      if(pane?.scale>1) paint(pane);
    }
  });
  for (const pane of panes) {
    const box=pane.figure;
    size.observe(box);
    box.addEventListener('load',e=>{
      if(e.target.tagName==='IMG' && pane.scale>1) paint(pane,true);
    },true);
    let touchTime=-Infinity;
    box.addEventListener('dblclick',e=>{
      if(performance.now()-touchTime<600) return;
      e.preventDefault();
      toggleAt(pane,{x:e.clientX,y:e.clientY});
    });
    box.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0) {pane.tap=null;return;}
      pane.drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:pane.x,top:pane.y};
      pane.moved=false;
      if(pane.scale>1) {
        e.stopPropagation();
        box.setPointerCapture(e.pointerId);
        box.classList.add('dragging');
      }
    });
    box.addEventListener('pointermove',e=>{
      const start=pane.drag;
      if(start?.id!==e.pointerId) return;
      const dx=e.clientX-start.x,dy=e.clientY-start.y;
      if(Math.abs(dx)+Math.abs(dy)>7) pane.moved=true;
      if(pane.scale>1) {
        pane.x=start.left+dx;
        pane.y=start.top+dy;
        paint(pane);
      }
    });
    box.addEventListener('pointerup',e=>{
      if(pane.drag?.id!==e.pointerId) return;
      if(pane.scale>1) e.stopPropagation();
      pane.drag=null;
      box.classList.remove('dragging');
      if(e.pointerType==='mouse') return;
      touchTime=performance.now();
      if(pane.moved) {pane.tap=null;return;}
      const tap=pane.tap;
      const pos={time:touchTime,x:e.clientX,y:e.clientY};
      if(tap && touchTime-tap.time<350 && Math.hypot(pos.x-tap.x,pos.y-tap.y)<40) toggleAt(pane,pos);
      else pane.tap=pos;
    });
    box.addEventListener('pointercancel',()=>{
      pane.drag=pane.tap=null;
      box.classList.remove('dragging');
    });
    box.addEventListener('keydown',e=>{
      const step=e.shiftKey?110:52;
      const delta={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];
      if(!delta||pane.scale===1) return;
      e.stopPropagation();
      e.preventDefault();
      pane.x+=delta[0];pane.y+=delta[1];
      paint(pane);
    });
  }
  control.onclick=()=>panes.some(p=>p.scale>1)?reset():enlarge();
  return {
    active:()=>panes.some(p=>p.scale>1),
    reset,
    enlarge,
    show(next, keep=false) {
      const both=keep && panes.some(p=>p.scale>1);
      item=next;
      control.hidden=!!next.video;
      if(both) {reset();enlarge();}
      else reset();
    }
  };
}
