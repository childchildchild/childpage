export async function firstVideoFrame(source) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  let timer;
  try {
    await new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Не удалось прочитать MP4. Выберите видео, которое воспроизводится в браузере.')), { once: true });
      timer = setTimeout(() => reject(new Error('Не удалось получить первый кадр видео. Попробуйте выбрать файл заново.')), 15000);
      video.src = source;
      video.load();
    });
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
