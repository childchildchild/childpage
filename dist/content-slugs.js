const transliteration = {
  а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'e', ж:'zh', з:'z', и:'i', й:'y',
  к:'k', л:'l', м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f',
  х:'h', ц:'ts', ч:'ch', ш:'sh', щ:'sch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya',
};

export function slugify(value) {
  const source = String(value || '').toLocaleLowerCase('ru-RU');
  let result = '';
  for (const character of source) {
    if (transliteration[character] !== undefined) result += transliteration[character];
    else if (/[a-z0-9]/.test(character)) result += character;
    else result += '-';
  }
  return result.replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 100).replace(/-$/g, '') || 'material';
}

export function assignSlugs(items) {
  const validSaved = item => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug || '') && item.slug.length <= 100;
  const reserved = new Set(items.filter(validSaved).map(item => item.slug));
  const used = new Set();
  return items.map(item => {
    const saved = validSaved(item);
    if (!saved && item.status === 'draft') return {...item, slug:''};
    const preferred = saved ? item.slug : slugify(item.title);
    let slug = preferred;
    let suffix = 2;
    while (used.has(slug) || (!saved && reserved.has(slug))) {
      const ending = `-${suffix++}`;
      slug = preferred.slice(0, 100 - ending.length).replace(/-$/g, '') + ending;
    }
    used.add(slug);
    return {...item, slug};
  });
}
