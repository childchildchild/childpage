const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const sourcePath = value => {
  if (!value) return '';
  if (value.startsWith('blob:') || value.startsWith('https://')) return value;
  return value.startsWith('/') ? value : `/${value}`;
};
function card(item) {
  document.body.className = '';
  document.body.innerHTML = `<main class="catalog-page"><section class="catalog-content"><div class="catalog-grid"><article class="catalog-card"><a href="#"><div class="catalog-image${item.image ? '' : ' is-empty'}">${item.image ? `<img src="${escapeText(sourcePath(item.image))}" alt="${escapeText(item.imageAlt)}">` : 'Ожидается изображение'}</div><h2>${escapeText(item.title || 'Название материала')}</h2><p>${escapeText(item.description || 'Короткое описание материала')}</p></a></article></div></section></main>`;
  document.querySelector('.catalog-card a').addEventListener('click', event => {
    event.preventDefault();
    parent.postMessage({type:'childpage-preview-navigation', mode:'page'}, location.origin);
  });
}
function richText(container, block) {
  if (block.type === 'paragraph' || block.type === 'heading') {
    const element = document.createElement(block.type === 'heading' ? 'h2' : 'p');
    for (const run of block.runs || []) {
      let node = document.createTextNode(run.text || '');
      if (run.bold || run.italic || run.underline || run.strike) {
        let wrapper = document.createElement(run.bold ? 'strong' : run.italic ? 'em' : run.underline ? 'u' : 's');
        wrapper.append(node);
        node = wrapper;
      }
      element.append(node);
    }
    container.append(element);
  } else if (block.type === 'list') {
    const list = document.createElement(block.ordered ? 'ol' : 'ul');
    for (const runs of block.items || []) {
      const item = document.createElement('li');
      item.textContent = (runs || []).map(run => run.text || '').join('');
      list.append(item);
    }
    container.append(list);
  } else if (block.type === 'image') {
    const figure = document.createElement('figure');
    figure.className = 'article-media';
    const image = document.createElement('img');
    image.src = sourcePath(block.src);
    image.alt = block.alt || '';
    figure.append(image);
    container.append(figure);
  }
}
function page(item) {
  document.body.className = '';
  document.body.innerHTML = `<main class="article-page"><header class="article-header"><a class="article-back" href="#" aria-label="Вернуться к карточке"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5 5 20l15 15M6 20h30"/></svg></a><span>${escapeText(item.label || '')}</span></header><article>${item.image ? `<img class="article-photo" src="${escapeText(sourcePath(item.image))}" alt="${escapeText(item.imageAlt)}">` : ''}<div class="article-body"><h1>${escapeText(item.title || 'Название материала')}</h1><p class="article-intro">${escapeText(item.description || 'Короткое описание материала')}</p><div class="article-text"></div></div></article></main>`;
  const text = document.querySelector('.article-text');
  if (Array.isArray(item.bodyBlocks)) item.bodyBlocks.forEach(block => richText(text, block));
  else if (item.body) text.textContent = item.body;
  document.querySelector('.article-back').addEventListener('click', event => {
    event.preventDefault();
    parent.postMessage({type:'childpage-preview-navigation', mode:'card'}, location.origin);
  });
}
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.data?.type !== 'childpage-preview') return;
  if (event.data.mode === 'page') page(event.data.item);
  else card(event.data.item);
  document.body.dataset.previewMode = event.data.mode;
});
parent.postMessage({type:'childpage-preview-ready'}, location.origin);
