import {initVideoPlayer} from './video-player.js?v=20261130-clean-seek1';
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
    if (requested >= 0) showViewer();
    else if (!preview) { const url = new URL(location.href); url.searchParams.delete('episode'); history.replaceState(null,'',url); }
    playlist.querySelector('[data-cartoon-watch]').addEventListener('click',()=>select(0,true));
    playlist.querySelector('[data-cartoon-close]').addEventListener('click',()=>{
      player.pause();viewer.hidden=true;hero.hidden=false;hero.scrollIntoView({block:'start'});
      if (!preview) { const url=new URL(location.href);url.searchParams.delete('episode');history.replaceState(null,'',url); }
    });
    const search=playlist.querySelector('[data-cartoon-search]'), rows=episodes.map(button=>button.closest('li')), list=playlist.querySelector('.cartoon-episodes');
    search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase('ru');rows.forEach((row,index)=>{row.hidden=!`${episodes[index].dataset.title} ${episodes[index].dataset.description}`.toLocaleLowerCase('ru').includes(query);});playlist.querySelector('[data-cartoon-empty]').hidden=rows.some(row=>!row.hidden);});
    for (const kind of ['search','sort']) {
      const toggle=playlist.querySelector(`[data-cartoon-${kind}-toggle]`),panel=playlist.querySelector(`[data-cartoon-${kind}-panel]`);
      toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)panel.querySelector('input,select').focus();});
    }
    playlist.querySelector('[data-cartoon-sort]').addEventListener('change',event=>{const ordered=event.target.value==='reverse'?[...rows].reverse():rows;list.append(...ordered);});
  }
}

if (typeof document !== 'undefined') initPlaylistPlayer(document.querySelector('[data-playlist]'));
