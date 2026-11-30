import {initVideoPlayer} from './video-player.js?v=20261130-clean-seek1';
import {enableMouseDrag} from './carousel-drag.js?v=20261127-1';
export function initPlaylistPlayer(playlist, {preview = false} = {}) {
  if (!playlist) return;
  const player = playlist.querySelector('video');
  initVideoPlayer(player);
  const episodes = [...playlist.querySelectorAll('[data-episode-id]')];
  const previous = playlist.querySelector('[data-episode-prev]');
  const next = playlist.querySelector('[data-episode-next]');
  const message = playlist.querySelector('[data-playlist-message]');
  let current = 0;
  const hero = playlist.querySelector('[data-cartoon-hero]'), viewer = playlist.querySelector('[data-cartoon-viewer]');
  function showViewer() {
    if (!viewer) return;
    hero.hidden = true; viewer.hidden = false;
    viewer.scrollIntoView({block:'start'});
  }
  function select(index, play = false) {
    if (index < 0 || index >= episodes.length) return;
    current = index;
    if (play) showViewer();
    const episode = episodes[index];
    player.pause();
    player.src = episode.dataset.src;
    player.poster = episode.dataset.poster;
    player.load();
    for (const row of episodes) row.removeAttribute('aria-current');
    episode.setAttribute('aria-current', 'true');
    previous.disabled = index === 0;
    next.disabled = index === episodes.length - 1;
    playlist.querySelector('[data-episode-count]').textContent = `Серия ${index + 1} из ${episodes.length}`;
    playlist.querySelector('[data-episode-title]').textContent = episode.dataset.title;
    playlist.querySelector('[data-episode-description]').textContent = episode.dataset.description;
    message.textContent = '';
    if (!preview) { const url = new URL(location.href); url.searchParams.set('episode', episode.dataset.episodeId); history.replaceState(null, '', url); }
    if (play) player.play().catch(() => { message.textContent = 'Нажмите ▶ в плеере, чтобы начать просмотр.'; });
  }
  episodes.forEach((episode, index) => episode.addEventListener('click', () => select(index, true)));
  previous.addEventListener('click', () => select(current - 1, true));
  next.addEventListener('click', () => select(current + 1, true));
  player.addEventListener('ended', () => { if (current + 1 < episodes.length) select(current + 1, true); else message.textContent = 'Все серии просмотрены!'; });
  player.addEventListener('error', () => { message.textContent = 'Не удалось загрузить серию. Попробуйте ещё раз или выберите другую.'; });
  const requested = preview ? -1 : episodes.findIndex(row => row.dataset.episodeId === new URLSearchParams(location.search).get('episode'));
  select(requested >= 0 ? requested : 0);
  if (viewer) {
    const description=playlist.querySelector('.cartoon-description'),expand=playlist.querySelector('[data-description-toggle]');
    const updateDescription=()=>{const text=description.querySelector('p');expand.hidden=expand.getAttribute('aria-expanded')!=='true'&&text.scrollHeight<=text.clientHeight+1;};
    expand.addEventListener('click',()=>{const expanded=expand.getAttribute('aria-expanded')!=='true';expand.setAttribute('aria-expanded',String(expanded));description.classList.toggle('is-collapsed',!expanded);expand.textContent=expanded?'Свернуть':'Подробнее';updateDescription();});
    new ResizeObserver(updateDescription).observe(description);
    playlist.ownerDocument.defaultView.requestAnimationFrame(updateDescription);
    playlist.ownerDocument.fonts?.ready.then(updateDescription);
    const track=playlist.querySelector('.cartoon-episodes'),railControls=playlist.querySelector('[data-series-controls]'),railPrev=playlist.querySelector('[data-series-prev]'),railNext=playlist.querySelector('[data-series-next]');
    enableMouseDrag(track);
    const updateRail=()=>{const max=track.scrollWidth-track.clientWidth;railControls.hidden=max<2;railPrev.disabled=track.scrollLeft<2;railNext.disabled=track.scrollLeft>=max-2;};
    const moveRail=direction=>{const card=track.firstElementChild;if(!card)return;track.scrollBy({left:(card.getBoundingClientRect().width+parseFloat(getComputedStyle(track).gap))*direction,behavior:playlist.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
    railPrev.addEventListener('click',()=>moveRail(-1));railNext.addEventListener('click',()=>moveRail(1));track.addEventListener('scroll',updateRail,{passive:true});
    track.addEventListener('keydown',event=>{if(event.target===track&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();moveRail(event.key==='ArrowLeft'?-1:1);}});
    new ResizeObserver(updateRail).observe(track);updateRail();
    if (requested >= 0) showViewer();
    else if (!preview) { const url = new URL(location.href); url.searchParams.delete('episode'); history.replaceState(null,'',url); }
    playlist.querySelector('[data-cartoon-watch]').addEventListener('click',()=>select(0,true));
    playlist.querySelector('[data-cartoon-close]').addEventListener('click',()=>{
      player.pause();viewer.hidden=true;hero.hidden=false;hero.scrollIntoView({block:'start'});
      if (!preview) { const url=new URL(location.href);url.searchParams.delete('episode');history.replaceState(null,'',url); }
    });

  }
}

if (typeof document !== 'undefined') initPlaylistPlayer(document.querySelector('[data-playlist]'));
