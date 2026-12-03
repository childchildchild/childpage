export const metrics = ['views', 'videoStarts', 'storyClicks'];
export function recordEvent(data, items, event, now = new Date()) {
  if (!event || typeof event !== 'object') return false;
  const item = items.find(item => item.id === event.id && item.status === 'published');
  if (!item || !metrics.includes(event.metric) ||
    (event.metric === 'storyClicks' && (item.type !== 'story' || !item.linkedId)) ||
    (event.metric === 'videoStarts' && !['video', 'cartoon', 'playlist', 'story'].includes(item.type))) return false;
  const day = new Date(now.getTime() + 10800000).toISOString().slice(0, 10);
  data.days ||= {};
  const bucket = data.days[day] ||= {};
  const counts = bucket[item.id] ||= {views:0, videoStarts:0, storyClicks:0};
  counts[event.metric]++;
  data.startedAt ||= now.toISOString();
  for (const key of Object.keys(data.days).sort().slice(0, -366)) delete data.days[key];
  return true;
}
