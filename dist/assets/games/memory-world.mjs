export const symbols = [
  { key: 'cat', face: '🐱', name: 'Котик', color: '#fff1d4' },
  { key: 'fox', face: '🦊', name: 'Лисичка', color: '#ffe6da' },
  { key: 'frog', face: '🐸', name: 'Лягушка', color: '#e4f1d9' },
  { key: 'apple', face: '🍎', name: 'Яблоко', color: '#ffe5e8' },
  { key: 'orange', face: '🍊', name: 'Апельсин', color: '#fff0cd' },
  { key: 'grape', face: '🍇', name: 'Виноград', color: '#eee5ff' },
];

export function createMemory(random = Math.random) {
  const cards = [...symbols, ...symbols].map((symbol, id) => ({ ...symbol, id }));
  for (let i = cards.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [cards[i], cards[other]] = [cards[other], cards[i]];
  }
  return { cards, open: [], matched: [], pending: false, complete: false };
}

export function reveal(state, index) {
  if (!state.cards[index] || state.complete || state.pending || state.open.includes(index) || state.matched.includes(index)) return 'ignored';
  state.open.push(index);
  if (state.open.length === 1) return 'first';
  const [a, b] = state.open;
  if (state.cards[a].key !== state.cards[b].key) {
    state.pending = true;
    return 'miss';
  }
  state.matched.push(a, b);
  state.open = [];
  state.complete = state.matched.length === state.cards.length;
  return state.complete ? 'complete' : 'match';
}

export function closeUnmatched(state) {
  if (!state.pending) return;
  state.open = [];
  state.pending = false;
}
