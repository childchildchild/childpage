export function shuffledPieces(count = 4, random = Math.random) {
  const result = Array.from({length:count}, (_, index) => index);
  for (let at = count - 1; at > 0; at--) {
    const swap = Math.floor(random() * (at + 1));
    [result[at], result[swap]] = [result[swap], result[at]];
  }
  if (result.every((value, index) => value === index) && count > 1) [result[0], result[1]] = [result[1], result[0]];
  return result;
}

export function nearSlot(piece, slot) {
  return Math.abs(piece.x - (slot.x + slot.width / 2)) <= slot.width * .65
    && Math.abs(piece.y - (slot.y + slot.height / 2)) <= slot.height * .65;
}

const progressKey = 'childpage-puzzles-progress-v1';
export function puzzleProgress(storage) {
  let saved = {}, persistent = true;
  try {
    const parsed = JSON.parse(storage.getItem(progressKey) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
  } catch { persistent = false; }
  const completed = theme => new Set(Array.isArray(saved[theme]) ? saved[theme].filter(id => typeof id === 'string') : []);
  return {
    completed,
    get persistent() { return persistent; },
    finish(theme, picture) {
      const ids = completed(theme); ids.add(picture);
      Object.defineProperty(saved, theme, {value:[...ids], writable:true, enumerable:true, configurable:true});
      try { storage.setItem(progressKey, JSON.stringify(saved)); }
      catch { persistent = false; }
    },
  };
}
