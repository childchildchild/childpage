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

// Every shared edge uses one direction, so neighbouring tabs and sockets fit.
export function puzzleShape(index, cols, rows) {
  const col = index % cols, row = Math.floor(index / cols);
  const edge = (x, y, axis) => ((x * 17 + y * 31 + axis * 13) % 2 ? 1 : -1);
  const sides = [
    row ? -edge(col, row - 1, 0) : 0,
    col < cols - 1 ? edge(col, row, 1) : 0,
    row < rows - 1 ? edge(col, row, 0) : 0,
    col ? -edge(col - 1, row, 1) : 0,
  ];
  const point = (side, u, v) => {
    const [x, y] = side === 0 ? [u, -v] : side === 1 ? [100 + v, u]
      : side === 2 ? [100 - u, 100 + v] : [-v, 100 - u];
    return `${x} ${y}`;
  };
  let path = 'M 0 0';
  sides.forEach((sign, side) => {
    if (!sign) { path += ` L ${point(side, 100, 0)}`; return; }
    const p = (u, v) => point(side, u, v * sign);
    path += ` L ${p(33, 0)} C ${p(39, 0)} ${p(39, 9)} ${p(37, 12)}`;
    path += ` C ${p(28, 29)} ${p(72, 29)} ${p(63, 12)}`;
    path += ` C ${p(61, 9)} ${p(61, 0)} ${p(67, 0)} L ${p(100, 0)}`;
  });
  return `${path} Z`;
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
