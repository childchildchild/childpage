(() => {
  const desktop = matchMedia('(min-width:600px)');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function animate(dialog, closing = false) {
    if (window.childpagePreferences?.prefersReducedMotion() ?? systemMotion.matches) return null;
    const resting = {opacity:1,transform:'translateY(0) scale(1)'};
    const hidden = desktop.matches
      ? {opacity:0,transform:'translateY(var(--space-7)) scale(.985)'}
      : {opacity:0,transform:'translateY(100%)'};
    return dialog.animate(closing ? [resting,hidden] : [hidden,resting], {
      duration:280,
      easing:'cubic-bezier(.22,.61,.36,1)',
      fill:'both',
    });
  }

  function swipeToClose(handle, close) {
    let start;
    handle.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0].clientY : undefined;
    }, {passive:true});
    handle.addEventListener('touchend', event => {
      if (start !== undefined && event.changedTouches[0].clientY - start > 60) close();
      start = undefined;
    }, {passive:true});
    handle.addEventListener('touchcancel', () => { start = undefined; }, {passive:true});
  }

  window.childpageSheet = {animate,swipeToClose};
})();
