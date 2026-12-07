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

const edgeProfiles = [
  {offset:0, width:34, neck:12, height:28, shoulder:10},
  {offset:-8, width:30, neck:9, height:21, shoulder:7},
  {offset:7, width:42, neck:14, height:27, shoulder:13},
  {offset:-5, width:38, neck:8, height:19, shoulder:12},
  {offset:6, width:32, neck:15, height:28, shoulder:8},
  {offset:0, width:46, neck:11, height:23, shoulder:15},
  {offset:-7, width:36, neck:13, height:26, shoulder:9},
  {offset:8, width:40, neck:10, height:22, shoulder:11},
];

// Neighbours read the same edge with opposite signs, so every tab fits its socket.
export function puzzleEdges(index, cols, rows, seed = 0) {
  const col = index % cols, row = Math.floor(index / cols);
  const edge = (x, y, axis) => {
    let hash = (((x + 1) * 73856093) ^ ((y + 1) * 19349663) ^ ((axis + 1) * 83492791) ^ ((seed + 1) * 2654435761)) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507) >>> 0;
    hash ^= hash >>> 13;
    return {sign:hash & 1 ? 1 : -1, profile:(hash >>> 3) % edgeProfiles.length};
  };
  const top = row ? edge(col, row - 1, 0) : null;
  const right = col < cols - 1 ? edge(col, row, 1) : null;
  const bottom = row < rows - 1 ? edge(col, row, 0) : null;
  const left = col ? edge(col - 1, row, 1) : null;
  return [
    top && {...top, sign:-top.sign}, right, bottom,
    left && {...left, sign:-left.sign},
  ];
}

export function puzzleShape(index, cols, rows, seed = 0) {
  const sides = puzzleEdges(index, cols, rows, seed);
  const point = (side, u, v) => {
    const [x, y] = side === 0 ? [u, -v] : side === 1 ? [100 + v, u]
      : side === 2 ? [100 - u, 100 + v] : [-v, 100 - u];
    return `${x} ${y}`;
  };
  let path = 'M 0 0';
  sides.forEach((edge, side) => {
    if (!edge) { path += ` L ${point(side, 100, 0)}`; return; }
    const {offset, width, neck, height, shoulder} = edgeProfiles[edge.profile];
    const center = 50 + offset * (side === 0 || side === 3 ? -1 : 1);
    const start = center - width / 2, end = center + width / 2;
    const leftNeck = start + shoulder / 2, rightNeck = end - shoulder / 2;
    const sign = edge.sign;
    const p = (u, v) => point(side, u, v * sign);
    path += ` L ${p(start, 0)} C ${p(start + shoulder, 0)} ${p(leftNeck + shoulder / 2, neck)} ${p(leftNeck, neck)}`;
    path += ` C ${p(start - shoulder, height)} ${p(end + shoulder, height)} ${p(rightNeck, neck)}`;
    path += ` C ${p(rightNeck - shoulder / 2, neck)} ${p(end - shoulder, 0)} ${p(end, 0)} L ${p(100, 0)}`;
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
