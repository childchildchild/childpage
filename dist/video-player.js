const icons = {play:'play',pause:'pause',back:'arrow-counter-clockwise',forward:'arrow-clockwise',sound:'speaker-high',mute:'speaker-slash',full:'arrows-out',exit:'arrows-in',settings:'gear',pip:'picture-in-picture',close:'x'};
const icon = name => `<i class="${['play','pause'].includes(name) ? 'ph-fill' : 'ph-bold'} ph-${icons[name]}" aria-hidden="true"></i>`;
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
  stage.innerHTML = `<div class="site-video-transport">${button('back','Назад на 10 секунд','back')}<button type="button" class="site-video-start" aria-label="Воспроизвести видео">${icon('play')}</button>${button('forward','Вперёд на 10 секунд','forward')}</div><span class="site-video-loading" role="status" aria-label="Загрузка видео" hidden></span>`;
  controls.innerHTML = `<label class="site-video-seek"><span class="site-video-sr">Позиция видео</span><input type="range" data-player="seek" min="0" max="100" step="0.1" value="0" disabled></label><div class="site-video-main">${button('play','Воспроизвести','play')}<div class="site-video-sound">${button('mute','Выключить звук','sound')}<label class="site-video-volume"><span class="site-video-sr">Громкость</span><input type="range" data-player="volume" min="0" max="1" step="0.05" value="1"></label></div><span class="site-video-time"><span data-player="elapsed">0:00</span><span class="site-video-divider"> / </span><span data-player="duration">0:00</span></span><span class="site-video-spacer"></span>${button('pip','Картинка в картинке','pip')}${button('settings','Настройки','settings','aria-expanded="false"')}${button('fullscreen','На весь экран','full')}</div>`;
  const menu = doc.createElement('div'); menu.className = 'site-video-menu select-menu'; menu.hidden = true; menu.setAttribute('role','group'); menu.setAttribute('aria-label','Настройки воспроизведения');
  menu.innerHTML = `<div class="site-video-menu-heading"><strong>Скорость воспроизведения</strong>${button('close-settings','Закрыть настройки','close')}</div><div class="site-video-rates">${[.5,.75,1,1.25,1.5,2].map(rate=>`<button class="select-option" type="button" data-player-speed="${rate}" aria-pressed="${rate===1}">${String(rate).replace('.',',')}×</button>`).join('')}</div>`;
  const status = doc.createElement('p'); status.className = 'site-video-status'; status.setAttribute('role','status'); status.hidden = true;
  video.muted = !win.childpagePreferences?.get().sound;
  video.autoplay = false;
  video.before(root); stage.prepend(video); root.append(stage, controls, menu, status); video.controls = false; video.playsInline = true;
  const get = name => root.querySelector(`[data-player="${name}"]`), start = stage.querySelector('.site-video-start'), loading = stage.querySelector('.site-video-loading');
  const seek = get('seek'), volume = get('volume');
  let hideTimer, controlsVisible = true, revealTouch = false;
  function showControls() {
    clearTimeout(hideTimer); controlsVisible = true; root.classList.remove('controls-hidden');
    if (!video.paused && !video.ended && menu.hidden) hideTimer = win.setTimeout(()=>{
      const active=doc.activeElement;
      if ((controls.contains(active) || menu.contains(active)) && active.matches(':focus-visible')) return;
      controlsVisible = false; root.classList.add('controls-hidden');
    },2600);
  }
  function closeMenu(returnFocus = false) { menu.hidden=true;get('settings').setAttribute('aria-expanded','false');if(returnFocus)get('settings').focus();showControls(); }
  let preferredRate = video.playbackRate || 1;
  function report(text = '') { status.textContent = text; status.hidden = !text; }
  function sync() {
    const paused = video.paused || video.ended;
    root.classList.toggle('is-playing', !paused);
    start.innerHTML = icon(paused?'play':'pause'); start.setAttribute('aria-label',paused?'Воспроизвести видео':'Пауза');
    get('play').innerHTML = icon(paused ? 'play' : 'pause'); get('play').setAttribute('aria-label', paused ? 'Воспроизвести' : 'Пауза'); get('play').title = paused ? 'Воспроизвести' : 'Пауза';
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    seek.max = duration || 100; seek.value = video.currentTime || 0; seek.disabled = !duration;
    seek.setAttribute('aria-valuetext', `${formatVideoTime(video.currentTime)} из ${formatVideoTime(duration)}`);
    seek.style.setProperty('--progress', `${duration ? video.currentTime / duration * 100 : 0}%`);
    get('elapsed').textContent = formatVideoTime(video.currentTime); get('duration').textContent = formatVideoTime(duration);
    const muted = video.muted || video.volume === 0;
    get('mute').innerHTML = icon(muted ? 'mute' : 'sound'); get('mute').setAttribute('aria-label',muted ? 'Включить звук' : 'Выключить звук'); get('mute').setAttribute('aria-pressed',String(muted)); volume.value = video.muted ? 0 : video.volume;
    volume.style.setProperty('--volume', `${Number(volume.value) * 100}%`);
    for (const option of menu.querySelectorAll('[data-player-speed]')) option.setAttribute('aria-pressed',String(Number(option.dataset.playerSpeed)===preferredRate));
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
  start.addEventListener('click',()=>{toggle();showControls();});
  video.addEventListener('click',()=>{
    if (!menu.hidden) {closeMenu();return;}
    if (win.matchMedia('(pointer:coarse)').matches && !video.paused) {
      if (controlsVisible) {clearTimeout(hideTimer);controlsVisible=false;root.classList.add('controls-hidden');} else showControls();
    } else {toggle();showControls();}
  });
  video.addEventListener('dblclick',event=>{event.preventDefault();if(win.matchMedia('(pointer:coarse)').matches){const rect=video.getBoundingClientRect();skip(event.clientX<rect.left+rect.width/2?-10:10);showControls();}else fullscreen();});
  get('play').addEventListener('click',()=>{toggle();showControls();});
  get('back').addEventListener('click',()=>skip(-10)); get('forward').addEventListener('click',()=>skip(10));
  seek.addEventListener('input',()=>{if (Number.isFinite(video.duration)) video.currentTime = Number(seek.value); sync();});
  get('mute').addEventListener('click',()=>{video.muted=!video.muted;win.childpagePreferences?.set('sound',!video.muted);sync();});
  volume.addEventListener('input',()=>{video.volume=Number(volume.value);video.muted=video.volume===0;win.childpagePreferences?.set('sound',!video.muted);sync();});
  get('settings').addEventListener('click',()=>{const open=menu.hidden;menu.hidden=!open;get('settings').setAttribute('aria-expanded',String(open));showControls();});
  get('close-settings').addEventListener('click',()=>closeMenu(true));
  menu.addEventListener('click',event=>{const option=event.target.closest('[data-player-speed]');if(!option)return;preferredRate=Number(option.dataset.playerSpeed);video.playbackRate=preferredRate;sync();closeMenu(true);});
  if (!doc.pictureInPictureEnabled || !video.requestPictureInPicture) get('pip').hidden=true;
  get('pip').addEventListener('click',async()=>{try{if(doc.pictureInPictureElement)await doc.exitPictureInPicture();else await video.requestPictureInPicture();}catch{report('Начните просмотр, затем откройте видео в отдельном окне.');}});
  root.addEventListener('pointermove',event=>{if(event.pointerType==='mouse')showControls();});
  root.addEventListener('focusin',showControls);
  root.addEventListener('pointerdown',event=>{if(event.target.closest('.site-video-controls,.site-video-menu,.site-video-transport')){clearTimeout(hideTimer);}});
  root.addEventListener('pointerdown',event=>{if(event.pointerType==='touch'&&event.target===video&&!controlsVisible){revealTouch=true;showControls();}});
  root.addEventListener('click',event=>{if(revealTouch){revealTouch=false;event.preventDefault();event.stopImmediatePropagation();}},true);
  root.addEventListener('pointercancel',()=>{revealTouch=false;});
  root.addEventListener('focusout',event=>{if(!menu.hidden&&!root.contains(event.relatedTarget))closeMenu();});
  root.addEventListener('pointerleave',()=>{if(!video.paused)showControls();});
  for(const event of ['play','pause','ended'])video.addEventListener(event,showControls);
  get('fullscreen').addEventListener('click',fullscreen);
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!menu.hidden){event.preventDefault();closeMenu(true);return;}
    if (event.key === 'Escape' && root.classList.contains('is-expanded')) {root.classList.remove('is-expanded');return;}
    if (event.target !== root && event.target !== video) return;
    const key=event.key.toLowerCase();
    if ([' ','k','arrowleft','arrowright','arrowup','arrowdown','m','f'].includes(key)) event.preventDefault();
    if (key===' '||key==='k') toggle();
    if (key==='arrowleft'||key==='arrowright') skip(key==='arrowleft'?-10:10);
    if (key==='m') {video.muted=!video.muted;win.childpagePreferences?.set('sound',!video.muted);sync();}
    if (key==='arrowup'||key==='arrowdown') {video.volume=Math.max(0,Math.min(1,video.volume+(key==='arrowup'?.1:-.1)));video.muted=false;win.childpagePreferences?.set('sound',true);sync();}
    if (key==='f') fullscreen();
  });
  for (const name of ['play','pause','ended','timeupdate','durationchange','volumechange','emptied']) video.addEventListener(name,sync);
  video.addEventListener('loadedmetadata',()=>{video.playbackRate=preferredRate;sync();});
  for (const name of ['waiting','loadstart']) video.addEventListener(name,()=>{loading.hidden=false;});
  for (const name of ['playing','canplay','loadeddata','error']) video.addEventListener(name,()=>{loading.hidden=true;});
  video.addEventListener('loadstart',()=>report());
  video.addEventListener('error',()=>report('Видео не загрузилось. Проверьте соединение и попробуйте ещё раз.'));
  root.addEventListener('fullscreenchange',()=>{const active=doc.fullscreenElement===root;get('fullscreen').innerHTML=icon(active?'exit':'full');get('fullscreen').setAttribute('aria-label',active?'Выйти из полного экрана':'На весь экран');});
  win?.addEventListener('pagehide',()=>{clearTimeout(hideTimer);video.pause();},{once:true});
  doc.addEventListener('childpage-preferences-change', event => { video.muted = !event.detail.sound; sync(); });
  if (win.childpagePreferences?.get().autoplayVideo && video.currentSrc) video.play().catch(() => {});
  sync(); return root;
}

if (typeof document !== 'undefined') document.querySelectorAll('video.content-player').forEach(initVideoPlayer);
