import {initVideoPlayer} from './video-player.js?v=20261130-clean-seek1';
import {enableMouseDrag} from './carousel-drag.js?v=20261127-1';

const durationCache = new Map();
function videoDuration(source, document) {
  const url = new URL(source, document.baseURI).href;
  if (!durationCache.has(url)) durationCache.set(url, new Promise(resolve => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const finish = () => {
      clearTimeout(timer);
      video.removeEventListener('loadedmetadata', finish);
      video.removeEventListener('error', finish);
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
      video.removeAttribute('src');
      video.load();
      resolve(duration);
    };
    const timer = setTimeout(finish, 15000);
    video.addEventListener('loadedmetadata', finish);
    video.addEventListener('error', finish);
    video.src = url;
    video.load();
  }));
  return durationCache.get(url);
}

async function showCartoonDuration(playlist, episodes) {
  const badge = playlist.querySelector('[data-cartoon-duration]');
  const remaining = [...episodes], durations = [];
  // Limit metadata requests when a cartoon contains many episodes.
  await Promise.all(Array.from({length: Math.min(3, remaining.length)}, async () => {
    while (remaining.length) {
      const episode = remaining.shift();
      durations.push(await videoDuration(episode.dataset.src, playlist.ownerDocument));
    }
  }));
  if (!durations.length || durations.some(duration => duration === null)) {
    badge.textContent = '— мин';
    badge.setAttribute('aria-label', 'Не удалось определить длительность');
    badge.setAttribute('aria-busy', 'false');
    return;
  }
  badge.textContent = `${Math.max(1, Math.ceil(durations.reduce((sum, duration) => sum + duration, 0) / 60))} мин`;
  badge.setAttribute('aria-label', `Общая длительность: ${badge.textContent}`);
  badge.setAttribute('aria-busy', 'false');
  badge.hidden = false;
}

function descriptionToggle(text, button, clamp = text) {
  const label = button.querySelector('span') || button;
  const update = () => {
    button.hidden = button.getAttribute('aria-expanded') !== 'true' && text.scrollHeight <= text.clientHeight + 1;
    text.classList.toggle('is-expandable', !button.hidden);
  };
  const setExpanded = expanded => {
    clamp.classList.toggle('is-collapsed', !expanded);
    button.setAttribute('aria-expanded', String(expanded));
    label.textContent = expanded ? 'Свернуть' : 'Подробнее';
    update();
  };
  button.addEventListener('click', () => setExpanded(button.getAttribute('aria-expanded') !== 'true'));
  text.addEventListener('click', event => {
    if (button.hidden || event.target.closest('a,button') || text.ownerDocument.defaultView.getSelection()?.toString()) return;
    button.click();
  });
  new ResizeObserver(update).observe(text);
  text.ownerDocument.fonts?.ready.then(update);
  const reset = () => {
    setExpanded(false);
    text.ownerDocument.defaultView.requestAnimationFrame(update);
  };
  reset();
  return reset;
}

function initCartoonDetails(playlist) {
    const description=playlist.querySelector('.cartoon-description'),expand=playlist.querySelector('[data-description-toggle]');
    if (description && expand) descriptionToggle(description.querySelector('p'), expand, description);
    const track=playlist.querySelector('.cartoon-episodes'),railControls=playlist.querySelector('[data-series-controls]'),railPrev=playlist.querySelector('[data-series-prev]'),railNext=playlist.querySelector('[data-series-next]');
    enableMouseDrag(track);
    const updateRail=()=>{const max=track.scrollWidth-track.clientWidth;railControls.hidden=playlist.hasAttribute('data-cartoon-watch-page')||max<2;railPrev.disabled=track.scrollLeft<2;railNext.disabled=track.scrollLeft>=max-2;};
    const moveRail=direction=>{const card=track.firstElementChild;if(!card)return;track.scrollBy({left:(card.getBoundingClientRect().width+parseFloat(getComputedStyle(track).gap))*direction,behavior:playlist.ownerDocument.defaultView.childpagePreferences?.prefersReducedMotion()?'instant':'smooth'});};
    railPrev.addEventListener('click',()=>moveRail(-1));railNext.addEventListener('click',()=>moveRail(1));track.addEventListener('scroll',updateRail,{passive:true});
    track.addEventListener('keydown',event=>{if(event.target===track&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();moveRail(event.key==='ArrowLeft'?-1:1);}});
    new ResizeObserver(updateRail).observe(track);updateRail();
}

export function initPlaylistPlayer(playlist, {preview = false} = {}) {
  if (!playlist) return;
  const player = playlist.querySelector('video');
  if (!player) {
    initCartoonDetails(playlist);
    showCartoonDuration(playlist, [...playlist.querySelectorAll('[data-episode-id]')]);
    const requested = new URLSearchParams(location.search).get('episode');
    if (!preview && requested) {
      const link = [...playlist.querySelectorAll('[data-episode-id]')].find(row => row.dataset.episodeId === requested);
      if (link) location.replace(link.href);
    }
    return;
  }
  initVideoPlayer(player);
  const episodes = [...playlist.querySelectorAll('[data-episode-id]')];
  const previous = playlist.querySelector('[data-episode-prev]');
  const next = playlist.querySelector('[data-episode-next]');
  const message = playlist.querySelector('[data-playlist-message]');
  let current = 0;
  const hero = playlist.querySelector('[data-cartoon-hero]'), viewer = playlist.querySelector('[data-cartoon-viewer]');
  const episodeText = playlist.querySelector('[data-episode-description]');
  const episodeToggle = playlist.querySelector('[data-episode-description-toggle]');
  const resetEpisodeDescription = episodeToggle ? descriptionToggle(episodeText, episodeToggle) : () => {};
  function showViewer() {
    if (!viewer) return;
    if (hero) hero.hidden = true; viewer.hidden = false;
    playlist.classList.add('is-watching');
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
    for (const row of episodes) {
      row.removeAttribute('aria-current');
      const card = row.closest('[data-cartoon-row]');
      if (card) card.hidden = playlist.hasAttribute('data-cartoon-watch-page') && row === episode;
    }
    episode.setAttribute('aria-current', 'true');
    previous.disabled = index === 0;
    next.disabled = index === episodes.length - 1;
    playlist.querySelector('[data-episode-count]').textContent = `Серия ${index + 1} из ${episodes.length}`;
    playlist.querySelector('[data-episode-title]').textContent = episode.dataset.title;
    playlist.querySelector('[data-episode-description]').textContent = episode.dataset.description;
    resetEpisodeDescription();
    message.textContent = '';
    if (!preview) { const url = new URL(location.href); url.searchParams.set('episode', episode.dataset.episodeId); history.replaceState(null, '', url); }
    if (play) player.play().catch(() => { if (!viewer) message.textContent = 'Нажмите кнопку воспроизведения в плеере.'; });
  }
  episodes.forEach((episode, index) => episode.addEventListener('click', () => select(index, true)));
  previous.addEventListener('click', () => select(current - 1, true));
  next.addEventListener('click', () => select(current + 1, true));
  player.addEventListener('ended', () => { if (window.childpagePreferences?.get().autoplayVideo && current + 1 < episodes.length) select(current + 1, true); });
  player.addEventListener('error', () => { message.textContent = 'Не удалось загрузить серию. Попробуйте ещё раз или выберите другую.'; });
  const requested = preview ? -1 : episodes.findIndex(row => row.dataset.episodeId === new URLSearchParams(location.search).get('episode'));
  select(requested >= 0 ? requested : 0, playlist.hasAttribute('data-cartoon-watch-page') && window.childpagePreferences?.get().autoplayVideo);
  if (viewer) {
    if (hero) showCartoonDuration(playlist, episodes);
    initCartoonDetails(playlist);
    if (requested >= 0 || playlist.hasAttribute('data-cartoon-watch-page')) showViewer();
    else if (!preview) { const url = new URL(location.href); url.searchParams.delete('episode'); history.replaceState(null,'',url); }
    playlist.querySelector('[data-cartoon-watch]')?.addEventListener('click',()=>select(0,true));
    if (hero) playlist.querySelector('[data-cartoon-close]').addEventListener('click',()=>{
      player.pause();viewer.hidden=true;hero.hidden=false;playlist.classList.remove('is-watching');hero.scrollIntoView({block:'start'});
      if (!preview) { const url=new URL(location.href);url.searchParams.delete('episode');history.replaceState(null,'',url); }
    });

  }
}

if (typeof document !== 'undefined') initPlaylistPlayer(document.querySelector('[data-playlist]'));
