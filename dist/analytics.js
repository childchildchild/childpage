(() => {
  if (window.childpageTrack) return;
  const sent = new Set();
  const send=event=>{fetch('/api/admin?action=track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event),keepalive:true}).catch(()=>{});};
  window.childpageSearchTrack=(query,results)=>send({metric:'search',query,results});
  if(typeof navigator!=='undefined'&&typeof location!=='undefined'&&!location.pathname.startsWith('/admin')){
    const ua=navigator.userAgent||'',ipad=/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
    const os=ipad?'iPadOS':/iPhone|iPod/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/CrOS/.test(ua)?'ChromeOS':/Macintosh|Mac OS X/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Other';
    const type=ipad||(/Android/.test(ua)&&!/Mobile/.test(ua))?'tablet':/Mobile|iPhone|iPod/.test(ua)?'mobile':/Windows|Macintosh|Linux|CrOS/.test(ua)?'desktop':'other';
    const browser=/YaBrowser/.test(ua)?'Yandex':/OPR\/|OPiOS/.test(ua)?'Opera':/Edg\/|EdgA\/|EdgiOS/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other';
    send({metric:'pageOpen',device:{type,os,browser}});
    window.addEventListener('pageshow',event=>{if(event.persisted)send({metric:'pageOpen',device:{type,os,browser}});});
  }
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
