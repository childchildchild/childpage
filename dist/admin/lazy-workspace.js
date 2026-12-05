export function lazyWorkspace({root, views, load, onError}) {
  let instance, pending, revision = 0;
  return {
    render(view) {
      const current = ++revision;
      if (!views.includes(view)) { root.hidden = true; root.removeAttribute('aria-busy'); instance?.hide(); return; }
      root.hidden = false;
      if (instance) { root.removeAttribute('aria-busy'); instance.render(view); return; }
      root.setAttribute('aria-busy','true');
      pending ||= Promise.resolve().then(load).then(value => instance = value).catch(error => { pending = null; throw error; });
      pending.then(api => {
        if (current !== revision) return;
        root.removeAttribute('aria-busy'); api.render(view);
      }).catch(error => { if (current === revision) { root.removeAttribute('aria-busy'); onError(error); } });
    },
    hide() { revision++; root.hidden = true; root.removeAttribute('aria-busy'); instance?.hide(); },
  };
}
