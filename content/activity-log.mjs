export function materialActions(previous, updated, actor, at = new Date().toISOString(), {autosave = false} = {}) {
  const before = new Map(previous.items.map(item => [item.id, item]));
  const after = new Set(updated.items.map(item => item.id));
  const entries = [];
  const articleText = item => {
    if (!Array.isArray(item?.bodyBlocks)) return String(item?.body || '');
    return item.bodyBlocks.map(block => {
      if (block.type === 'list') return block.items.map(runs => runs.map(run => run.text).join('')).join('\n');
      if (['poll','quiz'].includes(block.type)) return [block.question,...block.options.map(option => option.text),block.explanation].filter(Boolean).join('\n');
      return (block.runs || []).map(run => run.text).join('');
    }).filter(Boolean).join('\n\n');
  };
  const add = (item, kind, old) => {
    const entry={at, actor, kind, materialId:item.id, materialType:item.type, title:item.title || 'Без названия'};
    if (item.type === 'article' && old) {
      const beforeText=articleText(old),afterText=articleText(item);
      if(beforeText!==afterText)Object.assign(entry,{beforeText,afterText});
    }
    entries.push(entry);
  };
  for (const item of updated.items) {
    const old = before.get(item.id);
    if (!old) { add(item, 'created'); if (item.status === 'published') add(item, 'published'); continue; }
    if (JSON.stringify(old) === JSON.stringify(item)) continue;
    let statusAction=false;
    if (old.status === 'trashed' && item.status !== 'trashed') {add(item, 'restored', old);statusAction=true;}
    else if (old.status !== 'trashed' && item.status === 'trashed') {add(item, 'deleted', old);statusAction=true;}
    else if (old.status !== 'published' && item.status === 'published') {add(item, 'published', old);statusAction=true;}
    else if (['published','scheduled'].includes(old.status) && item.status === 'draft') {add(item, 'hidden', old);statusAction=true;}
    else if (old.status !== 'scheduled' && item.status === 'scheduled') {add(item, 'scheduled', old);statusAction=true;}
    const pinChanged=Boolean(old.pinOrder)!==Boolean(item.pinOrder);
    if(pinChanged)add(item,item.pinOrder?'pinned':'unpinned');
    const oldRest={...old,pinOrder:0,updatedAt:''},newRest={...item,pinOrder:0,updatedAt:''};
    if(!statusAction && JSON.stringify(oldRest)!==JSON.stringify(newRest) && (!autosave || item.type==='article' && articleText(old)!==articleText(item)))add(item,'changed',old);
  }
  for (const item of previous.items) if (!after.has(item.id)) add(item, 'deleted');
  return entries;
}
