import test from 'node:test';
import assert from 'node:assert/strict';
import {createBlocks,canPlace,hasMoves,placeBlock} from '../dist/assets/games/blocks-world.mjs';
const single = id=>({id,cells:[[0,0]],width:1,height:1,color:'#8bb2e9'});
const square = id=>({id,cells:[[0,0],[1,0],[0,1],[1,1]],width:2,height:2,color:'#a6cba5'});

test('starts with an empty 8×8 board and exactly three usable pieces',()=>{
  const state=createBlocks();
  assert.equal(state.board.length,64);assert.ok(state.board.every(cell=>!cell));
  assert.equal(state.tray.length,3);assert.equal(hasMoves(state),true);
  assert.equal(new Set(state.tray.map(piece=>piece.id)).size,3);
});
test('rejects overlap, out-of-bounds and invalid positions without changing state',()=>{
  const state=createBlocks();state.tray[0]=square(99);state.board[0]='#f1b277';
  const before=JSON.stringify(state);
  for(const [row,col] of [[0,0],[-1,2],[7,7],[2,-1],[1.5,2]])assert.equal(placeBlock(state,0,row,col).ok,false);
  assert.equal(JSON.stringify(state),before);assert.equal(canPlace(state.board,state.tray[0],2,2),true);
});
test('a completed row clears without disturbing other blocks',()=>{
  const state=createBlocks();state.tray=[single(90),square(91),square(92)];
  for(let col=0;col<7;col++)state.board[col]='#f1b277';state.board[60]='#a6cba5';
  const result=placeBlock(state,0,0,7);
  assert.equal(result.lines,1);assert.equal(result.cleared.length,8);assert.equal(result.points,40);
  assert.ok(state.board.slice(0,8).every(cell=>!cell));assert.equal(state.board[60],'#a6cba5');
});
test('row and column clear simultaneously, intersections count once and bonuses increase',()=>{
  const state=createBlocks();state.tray=[single(90),square(91),square(92)];
  for(let i=1;i<8;i++){state.board[i]='#f1b277';state.board[i*8]='#f1b277';}
  const result=placeBlock(state,0,0,0);
  assert.equal(result.lines,2);assert.equal(result.cleared.length,15);assert.equal(result.points,160);
  assert.equal(state.score,160);assert.ok(state.board.every(cell=>!cell));
});
test('only using all three pieces generates a new tray',()=>{
  const state=createBlocks(()=>0);state.tray=[single(90),single(91),single(92)];
  placeBlock(state,0,0,0);assert.equal(state.tray[0],null);assert.equal(state.tray[1].id,91);
  placeBlock(state,1,0,2);assert.equal(state.tray[1],null);
  placeBlock(state,2,0,4);assert.equal(state.tray.filter(Boolean).length,3);assert.ok(state.tray.every(piece=>piece.id<90));
});
test('ends when all remaining offered shapes are blocked and cannot score after ending',()=>{
  const state=createBlocks();
  state.board=Array.from({length:64},(_,i)=>(Math.floor(i/8)+i%8)%2===0?'#f1b277':null);
  state.tray=[single(90),square(91),square(92)];assert.equal(hasMoves(state),true);
  assert.equal(placeBlock(state,0,0,1).ok,true);assert.equal(state.ended,true);assert.equal(hasMoves(state),false);
  const before=JSON.stringify(state);assert.equal(placeBlock(state,1,1,1).ok,false);assert.equal(JSON.stringify(state),before);
});
test('a usable offered shape keeps the game going even if the other two cannot fit',()=>{
  const state=createBlocks();
  state.board=Array.from({length:64},(_,i)=>(Math.floor(i/8)+i%8)%2===0?'#f1b277':null);
  state.tray=[square(90),square(91),single(92)];assert.equal(hasMoves(state),true);
});

test('consecutive clears build combo bonuses and stronger effects; a normal move resets the streak',()=>{
  const state=createBlocks(()=>0);
  for(let combo=1;combo<=4;combo++){
    state.board=Array(64).fill(null);for(let i=0;i<7;i++)state.board[i]='#f38b22';
    const slot=state.tray.findIndex(Boolean);state.tray[slot]=single(100+combo);
    const result=placeBlock(state,slot,0,7);
    assert.equal(result.combo,combo);assert.equal(result.comboBonus,(combo-1)*20);assert.equal(result.points,40+(combo-1)*20);
    assert.equal(result.tier,combo===1?1:combo>=4?3:2);
  }
  const slot=state.tray.findIndex(Boolean);state.tray[slot]=single(110);
  assert.equal(placeBlock(state,slot,-1,0).ok,false);assert.equal(state.combo,4);
  const placed=placeBlock(state,slot,5,5);assert.equal(placed.combo,0);assert.equal(placed.comboBonus,0);assert.equal(placed.tier,0);
  assert.equal(createBlocks().combo,0);
});

test('a big simultaneous clear selects the strongest effect even without a previous combo',()=>{
  const state=createBlocks();
  for(let row=0;row<3;row++)for(let col=0;col<7;col++)state.board[row*8+col]='#9870ce';
  state.tray[0]={id:99,cells:[[0,0],[0,1],[0,2]],width:1,height:3,color:'#9870ce'};
  const result=placeBlock(state,0,0,7);
  assert.equal(result.lines,3);assert.equal(result.points,360);assert.equal(result.combo,1);assert.equal(result.tier,3);
});

test('placing any shape without clearing a line never adds points',()=>{
  const state=createBlocks();state.score=120;
  state.tray=[single(90),square(91),square(92)];
  for(const [slot,row,col] of [[0,0,0],[1,2,2],[2,5,5]]){
    const result=placeBlock(state,slot,row,col);
    assert.equal(result.ok,true);assert.equal(result.lines,0);assert.equal(result.points,0);assert.equal(result.comboBonus,0);assert.equal(state.score,120);
  }
});
