// Reuse the public story viewer's markup and stories.css inside the preview frame.
export function renderStoryPreview(doc, item, {image, video, link, onClose}) {
  doc.documentElement.classList.add('admin-story-preview');
  doc.body.classList.add('admin-story-preview');
  const screen=doc.createElement('dialog');
  screen.id='story-screen'; screen.className='story-screen'; screen.setAttribute('aria-labelledby','story-title');
  screen.innerHTML=`<div class="story-art" aria-hidden="true"></div>
    <video class="story-video" playsinline muted preload="metadata" aria-label="Видео сторис"></video>
    <div class="story-shade" aria-hidden="true"></div>
    <div class="story-header">
      <div class="story-progress" aria-hidden="true"><span class="finished"><b></b></span></div>
      <button class="story-sound" type="button" aria-label="Включить звук" hidden><i class="ph-bold ph-speaker-slash" aria-hidden="true"></i></button>
      <button class="story-close" type="button" aria-label="Закрыть предпросмотр"><i class="ph-bold ph-x" aria-hidden="true"></i></button>
    </div>
    <div class="story-content">
      <div class="story-copy"><h2 id="story-title"></h2><p class="story-text"></p></div>
      <a class="story-link" target="_blank" rel="noopener noreferrer" hidden>Читать статью <i class="ph-bold ph-arrow-right" aria-hidden="true"></i></a>
    </div>`;
  screen.querySelector('#story-title').textContent=item.title || '';
  screen.querySelector('.story-text').textContent=item.description || '';
  screen.querySelector('.story-art').style.backgroundImage=image ? `url(${JSON.stringify(image)})` : '';
  const target=screen.querySelector('.story-link'); target.hidden=!link;
  if(link)target.href=link;
  const close=screen.querySelector('.story-close'); close.hidden=!onClose;
  if(onClose){
    close.addEventListener('click',onClose);
    doc.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();onClose();}});
  }
  if(video){
    screen.classList.add('has-video');
    const player=screen.querySelector('.story-video');
    player.muted=true; player.loop=true; player.autoplay=true;
    player.poster=image || ''; player.src=video;
    const sound=screen.querySelector('.story-sound'); sound.hidden=false;
    sound.addEventListener('click',()=>{
      player.muted=!player.muted;
      sound.setAttribute('aria-label',player.muted?'Включить звук':'Выключить звук');
      sound.firstElementChild.className=`ph-bold ph-speaker-${player.muted?'slash':'high'}`;
    });
    screen.addEventListener('click',event=>{
      if(event.target.closest('button,a'))return;
      if(player.paused)player.play().catch(()=>{});else player.pause();
    });
    player.addEventListener('timeupdate',()=>{
      if(Number.isFinite(player.duration)&&player.duration>0)screen.querySelector('.story-progress b').style.width=`${player.currentTime/player.duration*100}%`;
    });
  }
  doc.body.append(screen); screen.show();
  if(video)screen.querySelector('.story-video').play().catch(()=>{});
}
