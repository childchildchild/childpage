export const metrics = ['views', 'videoStarts', 'storyClicks', 'pollAnswers', 'quizAnswers'];
export function interactionResults(data, item, block, since = '') {
  const options = Object.fromEntries(block.options.map(option => [option.id, 0]));
  let total = 0, correct = 0;
  for (const [date, materials] of Object.entries(data.days || {})) {
    if (date < since) continue;
    const result = materials[item.id]?.interactions?.[block.id];
    if (!result) continue;
    total += result.total || 0;
    correct += result.correct || 0;
    for (const option of block.options) options[option.id] += result.options?.[option.id] || 0;
  }
  return {total, correct, options};
}
export function recordEvent(data, items, event, now = new Date()) {
  if (!event || typeof event !== 'object') return false;
  const item = items.find(item => item.id === event.id && item.status === 'published');
  if (!item || !metrics.includes(event.metric) ||
    (event.metric === 'storyClicks' && (item.type !== 'story' || !item.linkedId)) ||
    (event.metric === 'videoStarts' && !['video', 'cartoon', 'playlist', 'story'].includes(item.type))) return false;
  const interaction = ['pollAnswers','quizAnswers'].includes(event.metric);
  const block = interaction && item.type === 'article' && item.bodyBlocks?.find(block => block.id === event.blockId && block.type === (event.metric === 'pollAnswers' ? 'poll' : 'quiz'));
  if (interaction && (!block || !block.options.some(option => option.id === event.optionId))) return false;
  const day = new Date(now.getTime() + 10800000).toISOString().slice(0, 10);
  data.days ||= {};
  const bucket = data.days[day] ||= {};
  const counts = bucket[item.id] ||= {views:0, videoStarts:0, storyClicks:0};
  if (interaction) {
    counts.interactions ||= {};
    const result = counts.interactions[block.id] ||= {total:0,correct:0,options:{}};
    result.total++;
    result.options[event.optionId] = (result.options[event.optionId] || 0) + 1;
    if (block.type === 'quiz' && event.optionId === block.correctOptionId) result.correct++;
  } else counts[event.metric]++;
  data.startedAt ||= now.toISOString();
  for (const key of Object.keys(data.days).sort().slice(0, -366)) delete data.days[key];
  return true;
}
