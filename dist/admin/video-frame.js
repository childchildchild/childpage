export function checkStoryVideoDuration(duration) {
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('Не удалось определить длительность видео. Выберите другой MP4 или WebM.');
  if (duration > 15) throw new Error('Видео для сторис должно быть не длиннее 15 секунд. Укоротите его и загрузите снова.');
}

export async function validateStoryVideoDuration(source) {
  const video=document.createElement('video');video.preload='metadata';video.muted=true;video.playsInline=true;
  let timer;
  try {
    await new Promise((resolve,reject)=>{
      video.addEventListener('loadedmetadata',resolve,{once:true});
      video.addEventListener('error',()=>reject(new Error('Не удалось прочитать видео сторис. Выберите другой MP4 или WebM.')),{once:true});
      timer=setTimeout(()=>reject(new Error('Не удалось проверить длительность видео. Попробуйте ещё раз.')),15000);
      video.src=source;video.load();
    });
    checkStoryVideoDuration(video.duration);
  } finally {clearTimeout(timer);video.pause();video.removeAttribute('src');video.load();}
}

export async function firstVideoFrame(source, {story=false} = {}) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  let timer;
  try {
    await new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Не удалось прочитать MP4 или WebM. Выберите видео, которое воспроизводится в браузере.')), { once: true });
      timer = setTimeout(() => reject(new Error('Не удалось получить первый кадр видео. Попробуйте выбрать файл заново.')), 15000);
      video.src = source;
      video.load();
    });
    if (story) checkStoryVideoDuration(video.duration);
    if (!video.videoWidth || !video.videoHeight) throw new Error('Не удалось определить размер видео.');
    const scale = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Не удалось подготовить первый кадр видео.');
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .88));
    if (!blob) throw new Error('Не удалось сохранить первый кадр видео.');
    return new File([blob], `story-frame-${Date.now()}.jpg`, { type: 'image/jpeg' });
  } finally {
    clearTimeout(timer);
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

export async function videoCoverFrames(source) {
  const video=document.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';video.crossOrigin='anonymous';
  function wait(event) {
    return new Promise((resolve,reject)=>{
      const finish=error=>{clearTimeout(timer);video.removeEventListener(event,ready);video.removeEventListener('error',failed);error?reject(error):resolve();};
      const ready=()=>finish(),failed=()=>finish(new Error('Не удалось получить кадры видео. Можно загрузить свою обложку.'));
      const timer=setTimeout(()=>finish(new Error('Видео загружается слишком долго. Попробуйте ещё раз или загрузите свою обложку.')),20000);
      video.addEventListener(event,ready,{once:true});video.addEventListener('error',failed,{once:true});
    });
  }
  try {
    const loaded=wait('loadeddata');video.src=source;video.load();await loaded;
    if(!video.videoWidth||!video.videoHeight||!Number.isFinite(video.duration)||video.duration<=0)throw new Error('Не удалось определить длительность видео. Загрузите свою обложку.');
    const scale=Math.min(1,800/Math.max(video.videoWidth,video.videoHeight)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
    const context=canvas.getContext('2d'),frames=[];
    for(const fraction of [.15,.5,.85]){
      const time=Math.max(0,Math.min(video.duration-.03,video.duration*fraction));
      if(Math.abs(video.currentTime-time)>.001){const ready=wait('seeked');video.currentTime=time;await ready;}
      context.drawImage(video,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
      if(!blob)throw new Error('Не удалось сохранить кадр.');
      frames.push({file:new File([blob],`episode-frame-${frames.length+1}.jpg`,{type:'image/jpeg'}),time});
    }
    return frames;
  } finally {video.pause();video.removeAttribute('src');video.load();}
}
