(() => {
  if (window.childpageTrack) return;
  const sent = new Set();
  window.childpageTrack = (id, metric, key = id) => {
    // Clicks are actions: count every transition, including after returning
    // to the homepage from the browser's back/forward cache.
    const deduplicate = metric !== 'storyClicks';
    if (!id || (deduplicate && sent.has(`${metric}:${key}`))) return;
    if (deduplicate) sent.add(`${metric}:${key}`);
    fetch('/api/admin?action=track', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id,metric}), keepalive:true}).catch(() => {});
  };
  const id = document.body.dataset.materialId;
  if (id) window.childpageTrack(id, 'views');
  document.addEventListener('play', event => {
    if (event.target.tagName !== 'VIDEO') return;
    const video = event.target;
    window.childpageTrack(video.dataset.materialId || id, 'videoStarts', `${video.dataset.materialId || id}:${video.currentSrc || video.src}`);
  }, true);
})();
