export const blockColors = ['#5c8dda', '#f38b22', '#56b568', '#9870ce', '#df697b', '#edbb35'];
const shapes = [
  [[0,0]], [[0,0],[1,0]], [[0,0],[0,1]],
  [[0,0],[1,0],[2,0]], [[0,0],[0,1],[0,2]],
  [[0,0],[1,0],[0,1],[1,1]],
  [[0,0],[1,0],[2,0],[3,0]], [[0,0],[0,1],[0,2],[0,3]],
  [[0,0],[1,0],[2,0],[3,0],[4,0]],
  [[0,0],[0,1],[1,1]], [[1,0],[0,1],[1,1]],
  [[0,0],[0,1],[0,2],[1,2]], [[0,0],[1,0],[1,1],[1,2]],
  [[0,0],[1,0],[2,0],[1,1]],
  [[1,0],[2,0],[0,1],[1,1]],
  [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]],
];

function newTray(state) {
  return Array.from({length:3}, () => {
    const cells = shapes[Math.floor(state.random() * shapes.length)].map(cell => [...cell]);
    return { id:state.nextId++, cells, width:Math.max(...cells.map(cell=>cell[0]))+1, height:Math.max(...cells.map(cell=>cell[1]))+1, color:blockColors[Math.floor(state.random()*blockColors.length)] };
  });
}

export function createBlocks(random = Math.random) {
  const state = { board:Array(64).fill(null), tray:[], score:0, combo:0, ended:false, nextId:1, random };
  state.tray = newTray(state);
  return state;
}

export function canPlace(board, piece, row, col) {
  if (!piece || !Number.isInteger(row) || !Number.isInteger(col)) return false;
  return piece.cells.every(([x,y]) => row+y>=0 && row+y<8 && col+x>=0 && col+x<8 && !board[(row+y)*8+col+x]);
}

export function hasMoves(state) {
  return state.tray.some(piece => piece && state.board.some((_, index) => canPlace(state.board,piece,Math.floor(index/8),index%8)));
}

export function placeBlock(state, slot, row, col) {
  const piece = state.tray[slot];
  if (state.ended || !canPlace(state.board,piece,row,col)) return {ok:false};
  for (const [x,y] of piece.cells) state.board[(row+y)*8+col+x] = piece.color;
  const rows = [], cols = [];
  for (let i=0;i<8;i++) {
    if (Array.from({length:8},(_,col)=>state.board[i*8+col]).every(Boolean)) rows.push(i);
    if (Array.from({length:8},(_,row)=>state.board[row*8+i]).every(Boolean)) cols.push(i);
  }
  const indexes = new Set([...rows.flatMap(row=>Array.from({length:8},(_,col)=>row*8+col)),...cols.flatMap(col=>Array.from({length:8},(_,row)=>row*8+col))]);
  const cleared = [...indexes].map(index=>({index,color:state.board[index]}));
  for (const index of indexes) state.board[index] = null;
  const lines = rows.length + cols.length;
  state.combo = lines ? state.combo + 1 : 0;
  const comboBonus = lines ? Math.min(9,state.combo-1)*lines*20 : 0;
  const points = lines * lines * 40 + comboBonus;
  const tier = !lines ? 0 : points>=300 || state.combo>=4 ? 3 : points>=120 || state.combo>=2 ? 2 : 1;
  state.score += points;
  state.tray[slot] = null;
  if (state.tray.every(piece=>!piece)) state.tray = newTray(state);
  state.ended = !hasMoves(state);
  return {ok:true,cleared,rows,cols,lines,points,combo:state.combo,comboBonus,tier};
}
