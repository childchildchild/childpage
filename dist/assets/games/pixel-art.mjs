// Small local sprites: the game and its cover use the same pixel artwork.
export const palette = { O:'#c78522', Y:'#ffcf55', H:'#ffe992', W:'#fffdfb', K:'#202d49', R:'#ff752b', A:'#ffb52d', C:'#fffdfb', S:'#cbd9f3', G:'#cbcced', L:'#b4b5db', T:'#fff2b8' };
const sprite = rows => {
  const width = Math.max(...rows.map(row => row.length));
  return rows.map(row => row.padEnd(width, ' '));
};
export const bird = sprite([
  '     OOOOOO',
  '   OOYYYYYYOO',
  '  OYYHHYYYYYYO',
  ' OYYHYYYYYYWKYO',
  ' OYYYYYYYYYKKYO',
  'OOYYYYYYYYYYYYOO',
  'OYYYYYYYOOYYYYRRR',
  ' OYYYOOOAAOOYRRRR',
  '  OYYAAAAAAOO',
  '   OOAAAAOO',
  '     OOOO',
]);
export const birdUp = sprite([
  '     OOOOOO',
  '   OOYYYYYYOO',
  '  OYYHHYYYYYYO',
  ' OYYHOOOYYYWKYO',
  ' OYYOAAAOYYKKYO',
  'OOYYOAAAAOYYYYOO',
  'OYYYYOAAAOYYYYRRR',
  ' OYYYYOOOYYYYRRRR',
  '  OYYYYYYYYOO',
  '   OOYYYYOO',
  '     OOOO',
]);
export const cloud = sprite([
  '    CCCC',
  '   CCCCCC',
  ' CCCCCCCCCC',
  'CCCCCCCCCCCC',
  'CCCCCCCCCCCC',
  ' CCCCCCCCCC',
  '  SSSSSSSS',
]);
export const star = sprite([
  '    Y',
  '   YHY',
  '   YHY',
  'YYYHHHYYY',
  ' YHHHHHY',
  '  YHHHY',
  '  YHYHY',
  ' YY   YY',
]);
export const sun = sprite([
  '   TTTTT',
  ' TTTTTTTTT',
  ' TTTTTTTTT',
  'TTTTTTTTTTT',
  'TTTTTTTTTTT',
  'TTTTTTTTTTT',
  ' TTTTTTTTT',
  ' TTTTTTTTT',
  '   TTTTT',
]);
