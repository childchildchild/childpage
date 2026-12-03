export function formatAdminDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(date)
    : '';
}

export function scheduleInput(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 16) : '';
}

export function scheduleDate(value) {
  if (!value) return '';
  const date = new Date(`${value}:00+03:00`);
  return Number.isFinite(date.getTime()) && scheduleInput(date.toISOString()) === value ? date.toISOString() : '';
}

export function duplicateMaterial(item, id, now = new Date().toISOString()) {
  if (item.type === 'game') throw new Error('Создание копий игр недоступно.');
  const copy = { ...structuredClone(item), id, slug: '', title: `Копия — ${item.title || 'Без названия'}`.slice(0, 160), status: 'draft', publishedAt: '', scheduledAt: '', unpublishAt: '', updatedAt: now };
  delete copy.deletedAt;
  delete copy.previousStatus;
  copy.pinOrder = 0;
  return copy;
}

export function bulkMaterials(content, ids, action, now = new Date().toISOString()) {
  const selected = new Set(ids);
  return { ...content, items: content.items.map(item => {
    if (!selected.has(item.id) || item.status === 'trashed') return item;
    if (action === 'pin' || action === 'unpin') {
      const pinOrder = action === 'pin' ? 1 : 0;
      return Boolean(item.pinOrder) === Boolean(pinOrder) ? item : {...item, pinOrder, updatedAt:now};
    }
    if (action === 'trash') return { ...item, status: 'trashed', previousStatus: item.status, deletedAt: now, updatedAt: now };
    if (action === 'unpublish' && ['published', 'scheduled'].includes(item.status)) return { ...item, status: 'draft', scheduledAt: '', unpublishAt: '', updatedAt: now };
    if (action === 'publish' && item.status === 'draft') return { ...item, status: 'published', publishedAt: item.publishedAt || now, scheduledAt: '', unpublishAt: '', updatedAt: now };
    return item;
  }) };
}
