export function assignAutomaticNewBadges(items) {
  const newestPublishedIds = new Set(
    items
      .filter(item => item.status === 'published' && item.type !== 'story')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 5)
      .map(item => item.id),
  );

  return items.map(item => ({
    ...item,
    cardStatus: newestPublishedIds.has(item.id)
      ? 'new'
      : item.cardStatus === 'new' ? '' : item.cardStatus || '',
  }));
}
