import {initVideoPlayer} from './video-player.js?v=20261130-player-polish1';
const playlist = document.querySelector('[data-playlist]');
if (playlist) {
  const player = playlist.querySelector('video');
  initVideoPlayer(player);
  const episodes = [...playlist.querySelectorAll('[data-episode-id]')];
  const previous = playlist.querySelector('[data-episode-prev]');
  const next = playlist.querySelector('[data-episode-next]');
  const message = playlist.querySelector('[data-playlist-message]');
  let current = 0;
  function select(index, play = false) {
    if (index < 0 || index >= episodes.length) return;
    current = index;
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
    const url = new URL(location.href); url.searchParams.set('episode', episode.dataset.episodeId);
    history.replaceState(null, '', url);
    if (play) player.play().catch(() => { message.textContent = 'Нажмите ▶ в плеере, чтобы начать просмотр.'; });
  }
  episodes.forEach((episode, index) => episode.addEventListener('click', () => select(index, true)));
  previous.addEventListener('click', () => select(current - 1, true));
  next.addEventListener('click', () => select(current + 1, true));
  player.addEventListener('ended', () => { if (current + 1 < episodes.length) select(current + 1, true); else message.textContent = 'Все серии просмотрены!'; });
  player.addEventListener('error', () => { message.textContent = 'Не удалось загрузить серию. Попробуйте ещё раз или выберите другую.'; });
  const requested = episodes.findIndex(row => row.dataset.episodeId === new URLSearchParams(location.search).get('episode'));
  select(requested >= 0 ? requested : 0);
}
