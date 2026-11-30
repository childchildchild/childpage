const icons = {
  play:'<path d="m9 5 11 7-11 7z"/>', pause:'<path d="M8 5v14M16 5v14"/>',
  back:'<path d="M4 8a9 9 0 1 1-1 8M4 3v5h5"/><text x="12" y="16" fill="currentColor" stroke="none" text-anchor="middle" font-size="8" font-family="Arial">10</text>', forward:'<path d="M20 8a9 9 0 1 0 1 8M20 3v5h-5"/><text x="12" y="16" fill="currentColor" stroke="none" text-anchor="middle" font-size="8" font-family="Arial">10</text>',
  sound:'<path d="m11 4-6 5H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 4a11 11 0 0 1 0 16"/>', mute:'<path d="m11 4-6 5H2v6h3l6 5zM16 9l6 6M22 9l-6 6"/>',
  full:'<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>', exit:'<path d="M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
export function formatVideoTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds), hours = Math.floor(whole / 3600), minutes = Math.floor(whole / 60) % 60;
  return (hours ? `${hours}:${String(minutes).padStart(2,'0')}` : String(minutes)) + ':' + String(whole % 60).padStart(2,'0');
}

export function initVideoPlayer(video) {
  if (video.closest('.site-video')) return video.closest('.site-video');
  const doc = video.ownerDocument, win = doc.defaultView;
  const root = doc.createElement('section'); root.className = 'site-video'; root.tabIndex = 0; root.setAttribute('aria-label','Видеоплеер');
  const stage = doc.createElement('div'); stage.className = 'site-video-stage';
  const controls = doc.createElement('div'); controls.className = 'site-video-controls';
  const button = (action, label, glyph, extra = '') => `<button type="button" data-player="${action}" aria-label="${label}" title="${label}" ${extra}>${icon(glyph)}</button>`;
  stage.innerHTML = `<button type="button" class="site-video-start" aria-label="Воспроизвести видео">${icon('play')}</button><span class="site-video-loading" role="status" hidden>Загрузка…</span>`;
  controls.innerHTML = `<label class="site-video-seek"><span class="site-video-sr">Позиция видео</span><input type="range" data-player="seek" min="0" max="100" step="0.1" value="0" disabled></label><div class="site-video-main">${button('play','Воспроизвести','play')}${button('back','Назад на 10 секунд','back')}${button('forward','Вперёд на 10 секунд','forward')}<span class="site-video-time"><span data-player="elapsed">0:00</span><span class="site-video-divider"> / </span><span data-player="duration">0:00</span></span>${button('fullscreen','На весь экран','full')}</div><div class="site-video-settings">${button('mute','Выключить звук','sound')}<label class="site-video-volume"><span class="site-video-sr">Громкость</span><input type="range" data-player="volume" min="0" max="1" step="0.05" value="1"></label><label class="site-video-speed"><span>Скорость</span><select data-player="speed" aria-label="Скорость воспроизведения"><option value="0.5">0,5×</option><option value="0.75">0,75×</option><option value="1" selected>1×</option><option value="1.25">1,25×</option><option value="1.5">1,5×</option><option value="2">2×</option></select></label></div>`;
  const status = doc.createElement('p'); status.className = 'site-video-status'; status.setAttribute('role','status'); status.hidden = true;
  video.before(root); stage.prepend(video); root.append(stage, controls, status); video.controls = false; video.playsInline = true;
  const get = name => root.querySelector(`[data-player="${name}"]`), start = stage.querySelector('.site-video-start'), loading = stage.querySelector('.site-video-loading');
  const seek = get('seek'), volume = get('volume'), speed = get('speed');
  let preferredRate = video.playbackRate || 1;
  function report(text = '') { status.textContent = text; status.hidden = !text; }
  function sync() {
    const paused = video.paused || video.ended;
    root.classList.toggle('is-playing', !paused); start.hidden = !paused;
    get('play').innerHTML = icon(paused ? 'play' : 'pause'); get('play').setAttribute('aria-label', paused ? 'Воспроизвести' : 'Пауза'); get('play').title = paused ? 'Воспроизвести' : 'Пауза';
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    seek.max = duration || 100; seek.value = video.currentTime || 0; seek.disabled = !duration;
    seek.setAttribute('aria-valuetext', `${formatVideoTime(video.currentTime)} из ${formatVideoTime(duration)}`);
    seek.style.setProperty('--progress', `${duration ? video.currentTime / duration * 100 : 0}%`);
    get('elapsed').textContent = formatVideoTime(video.currentTime); get('duration').textContent = formatVideoTime(duration);
    const muted = video.muted || video.volume === 0;
    get('mute').innerHTML = icon(muted ? 'mute' : 'sound'); get('mute').setAttribute('aria-label',muted ? 'Включить звук' : 'Выключить звук'); get('mute').setAttribute('aria-pressed',String(muted)); volume.value = video.muted ? 0 : video.volume;
    speed.value = String(preferredRate);
  }
  async function toggle() {
    if (!video.paused && !video.ended) video.pause();
    else { if (video.ended) video.currentTime = 0; try { await video.play(); report(); } catch { report('Не удалось начать просмотр. Нажмите ▶ ещё раз.'); } }
  }
  function skip(seconds) { if (Number.isFinite(video.duration)) video.currentTime = Math.min(video.duration,Math.max(0,video.currentTime + seconds)); sync(); }
  async function fullscreen() {
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen();
      else if (root.requestFullscreen && doc.fullscreenEnabled) await root.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
      else { root.classList.toggle('is-expanded'); get('fullscreen').setAttribute('aria-pressed',String(root.classList.contains('is-expanded'))); }
    } catch { report('Не удалось открыть полный экран. Попробуйте ещё раз.'); }
  }
  start.addEventListener('click',toggle); video.addEventListener('click',toggle); get('play').addEventListener('click',toggle);
  get('back').addEventListener('click',()=>skip(-10)); get('forward').addEventListener('click',()=>skip(10));
  seek.addEventListener('input',()=>{if (Number.isFinite(video.duration)) video.currentTime = Number(seek.value); sync();});
  get('mute').addEventListener('click',()=>{video.muted=!video.muted; sync();});
  volume.addEventListener('input',()=>{video.volume=Number(volume.value);video.muted=video.volume===0;sync();});
  speed.addEventListener('change',()=>{preferredRate=Number(speed.value);video.playbackRate=preferredRate;});
  get('fullscreen').addEventListener('click',fullscreen);
  root.addEventListener('keydown',event=>{
    if (event.key === 'Escape' && root.classList.contains('is-expanded')) {root.classList.remove('is-expanded');return;}
    if (event.target !== root && event.target !== video) return;
    const key=event.key.toLowerCase();
    if ([' ','k','arrowleft','arrowright','arrowup','arrowdown','m','f'].includes(key)) event.preventDefault();
    if (key===' '||key==='k') toggle();
    if (key==='arrowleft'||key==='arrowright') skip(key==='arrowleft'?-10:10);
    if (key==='m') {video.muted=!video.muted;sync();}
    if (key==='arrowup'||key==='arrowdown') {video.volume=Math.max(0,Math.min(1,video.volume+(key==='arrowup'?.1:-.1)));video.muted=false;sync();}
    if (key==='f') fullscreen();
  });
  for (const name of ['play','pause','ended','timeupdate','durationchange','volumechange','emptied']) video.addEventListener(name,sync);
  video.addEventListener('loadedmetadata',()=>{video.playbackRate=preferredRate;sync();});
  for (const name of ['waiting','loadstart']) video.addEventListener(name,()=>{loading.hidden=false;});
  for (const name of ['playing','canplay','loadeddata','error']) video.addEventListener(name,()=>{loading.hidden=true;});
  video.addEventListener('loadstart',()=>report());
  video.addEventListener('error',()=>report('Видео не загрузилось. Проверьте соединение и попробуйте ещё раз.'));
  root.addEventListener('fullscreenchange',()=>{const active=doc.fullscreenElement===root;get('fullscreen').innerHTML=icon(active?'exit':'full');get('fullscreen').setAttribute('aria-label',active?'Выйти из полного экрана':'На весь экран');});
  win?.addEventListener('pagehide',()=>video.pause(),{once:true});
  sync(); return root;
}

if (typeof document !== 'undefined') document.querySelectorAll('video.content-player').forEach(initVideoPlayer);
