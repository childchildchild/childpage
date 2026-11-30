function field(value, max) {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > max) throw new Error('Проверьте название и описание серии.');
  return value.trim();
}
function safeSource(source) {
  if (/^assets\//.test(source)) return source.slice(7).split('/').every(part => part && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part));
  try { return new URL(source).protocol === 'https:'; } catch { return false; }
}
export function normalizeCartoonEpisodes(value = [], complete = false) {
  if (!Array.isArray(value) || value.length > 200) throw new Error('В мультфильме может быть до 200 серий.');
  if (complete && !value.length) throw new Error('Добавьте хотя бы одну серию мультфильма.');
  const seen = new Set();
  return value.map(episode => {
    if (!episode || typeof episode.id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(episode.id) || seen.has(episode.id)) throw new Error('Проверьте идентификаторы серий мультфильма.');
    seen.add(episode.id);
    const result = {id:episode.id,title:field(episode.title,160),description:field(episode.description,1000),mediaUrl:field(episode.mediaUrl,1000),image:field(episode.image,1000)};
    if (complete && (!result.title || !safeSource(result.mediaUrl) || result.image && !safeSource(result.image))) throw new Error('У каждой серии должны быть название и корректная ссылка на видео.');
    return result;
  });
}
