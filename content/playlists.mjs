export function normalizeEpisodeIds(value = []) {
  if (!Array.isArray(value) || value.length > 200 || value.some(id => typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) || new Set(value).size !== value.length) {
    throw new Error('Добавьте до 200 разных видео в плейлист.');
  }
  return [...value];
}

export function playlistEpisodes(playlist, items) {
  if (playlist.type === 'cartoon') return (playlist.episodes || []).filter(episode => episode.title && episode.mediaUrl);
  const videos = new Map(items.filter(item => item.type === 'video' && item.status === 'published' && item.mediaUrl).map(item => [item.id, item]));
  return normalizeEpisodeIds(playlist.episodeIds).map(id => videos.get(id)).filter(Boolean);
}
