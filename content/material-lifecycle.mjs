export const revisionLimit = 3;

export function updateRevisions(previous, updated, history, now = new Date().toISOString()) {
  const next = {};
  for (const item of updated.items) {
    const old = previous.items.find(record => record.id === item.id);
    const revisions = Array.isArray(history[item.id]) ? history[item.id] : [];
    next[item.id] = old && JSON.stringify(old) !== JSON.stringify(item)
      ? [{ savedAt: old.updatedAt || now, archivedAt: now, item: structuredClone(old) }, ...revisions].slice(0, revisionLimit)
      : revisions.slice(0, revisionLimit);
  }
  return next;
}

export function applySchedule(content, now = new Date()) {
  let changed = false;
  const timestamp = now.toISOString();
  const items = content.items.map(item => {
    if (item.status === 'planned' || item.previousStatus === 'planned') {
      changed = true;
      return { ...item, status: item.status === 'planned' ? 'draft' : item.status, ...(item.previousStatus === 'planned' ? { previousStatus: 'draft' } : {}) };
    }
    if (!['scheduled', 'published'].includes(item.status)) return item;
    if (item.type === 'story' && item.unpublishAt && Date.parse(item.unpublishAt) <= now.getTime()) {
      changed = true;
      return { ...item, status: 'draft', scheduledAt: '', unpublishAt: '', updatedAt: timestamp };
    }
    if (item.status === 'scheduled' && Date.parse(item.scheduledAt) <= now.getTime()) {
      changed = true;
      return { ...item, status: 'published', publishedAt: item.scheduledAt, scheduledAt: '', updatedAt: timestamp };
    }
    return item;
  });
  return changed ? { ...content, items } : content;
}
