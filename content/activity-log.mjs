export function materialActions(previous, updated, actor, at = new Date().toISOString(), {autosave = false} = {}) {
  const before = new Map(previous.items.map(item => [item.id, item]));
  const after = new Set(updated.items.map(item => item.id));
  const entries = [];
  const add = (item, kind) => entries.push({at, actor, kind, materialId:item.id, materialType:item.type, title:item.title || 'Без названия'});
  for (const item of updated.items) {
    const old = before.get(item.id);
    if (!old) { add(item, 'created'); if (item.status === 'published') add(item, 'published'); continue; }
    if (JSON.stringify(old) === JSON.stringify(item)) continue;
    if (old.status === 'trashed' && item.status !== 'trashed') add(item, 'restored');
    else if (old.status !== 'trashed' && item.status === 'trashed') add(item, 'deleted');
    else if (old.status !== 'published' && item.status === 'published') add(item, 'published');
    else if (['published','scheduled'].includes(old.status) && item.status === 'draft') add(item, 'hidden');
    else if (old.status !== 'scheduled' && item.status === 'scheduled') add(item, 'scheduled');
    else if (!autosave) add(item, 'changed');
  }
  for (const item of previous.items) if (!after.has(item.id)) add(item, 'deleted');
  return entries;
}
