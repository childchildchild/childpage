(() => {
  const types = {
    video: { label: 'Видео', icon: 'play-circle' },
    article: { label: 'Статья', icon: 'article' },
    cartoon: { label: 'Мультик', icon: 'film-strip' },
    tale: { label: 'Сказка', icon: 'book-open' },
    game: { label: 'Игра', icon: 'puzzle-piece' },
    audio: { label: 'Слушать', icon: 'headphones' },
  };
  const statuses = {
    new: { label: 'Новое', icon: 'sparkle' },
    interesting: { label: 'Интересно', icon: 'fire' },
    recommended: { label: 'Советуем', icon: 'thumbs-up' },
  };

  function badge(doc, className, data) {
    const element = doc.createElement('span');
    element.className = className;
    const icon = doc.createElement('i');
    icon.className = `ph-bold ph-${data.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    const label = doc.createElement('span');
    label.textContent = data.label;
    element.append(icon, label);
    return element;
  }

  function resolveType(item) {
    if (Object.hasOwn(types, item.cardType || '')) return item.cardType;
    if (['playlist', 'cartoon'].includes(item.type)) return 'video';
    if (item.type === 'article' && item.category === 'tales') return 'tale';
    return Object.hasOwn(types, item.type) ? item.type : 'article';
  }

  window.childpageCardBadges = {
    resolveType,
    decorate(visual, item) {
      visual.querySelectorAll('.card-type-badge, .card-status-badge').forEach(element => element.remove());
      visual.classList.add('card-visual');
      const doc = visual.ownerDocument;
      const type = types[resolveType(item)];
      visual.append(badge(doc, 'card-type-badge', type));
      if (Object.hasOwn(statuses, item.cardStatus || '')) {
        visual.append(badge(doc, `card-status-badge card-status-${item.cardStatus}`, statuses[item.cardStatus]));
      }
    },
  };
})();
