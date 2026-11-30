const alphabet = [...'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'];

function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const other = Math.floor(random() * (i + 1));
    [result[i], result[other]] = [result[other], result[i]];
  }
  return result;
}

export function createWords(entries, random = Math.random) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Список слов пуст');
  const words = entries.map(entry => {
    const word = String(entry.word || '').trim().toLocaleUpperCase('ru');
    if (!/^[А-ЯЁ]{3,6}$/.test(word) || typeof entry.emoji !== 'string' || !entry.emoji.trim()) throw new Error('Нужны слово из 3–6 русских букв и эмодзи');
    return { word, emoji: entry.emoji };
  });
  if (new Set(words.map(entry => entry.word)).size !== words.length) throw new Error('В списке повторяются слова');
  const state = { words, order: shuffled(words, random), round: 0, bank: [], used: [], filled: [], complete: false, random };
  prepare(state);
  return state;
}

function prepare(state) {
  state.current = state.order[state.round];
  state.filled = []; state.used = []; state.complete = false;
  const letters = [...state.current.word];
  const extras = shuffled(alphabet.filter(letter => !letters.includes(letter)), state.random).slice(0, state.random() < .5 ? 2 : 3);
  state.bank = shuffled([...letters, ...extras].map((letter, id) => ({ letter, id })), state.random);
  if (state.bank.slice(0, letters.length).map(token => token.letter).join('') === state.current.word) state.bank.push(state.bank.shift());
}

export function nextLetter(state) {
  return state.complete ? null : state.current.word[state.filled.length];
}

export function chooseLetter(state, id) {
  const token = state.bank.find(token => token.id === id);
  if (!token || state.complete || state.used.includes(id)) return 'ignored';
  if (token.letter !== nextLetter(state)) return 'wrong';
  state.used.push(id); state.filled.push(token.letter);
  state.complete = state.filled.join('') === state.current.word;
  return state.complete ? 'complete' : 'correct';
}

export function advanceWord(state) {
  if (!state.complete) return false;
  state.round++;
  if (state.round === state.order.length) {
    const previous = state.current.word;
    state.order = shuffled(state.words, state.random);
    if (state.order.length > 1 && state.order[0].word === previous) state.order.push(state.order.shift());
    state.round = 0;
  }
  prepare(state);
  return true;
}
