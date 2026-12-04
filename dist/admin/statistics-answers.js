import {safeCount} from './statistics-utils.js?v=20261204-review1';
export function collectAnswers(days,items){
  const materials=new Map(items.map(item=>[item.id,item])),entries=new Map();
  for(const rows of Object.values(days))for(const [materialId,counts]of Object.entries(rows))for(const [blockId,result]of Object.entries(counts.interactions||{})){
    if(!result||typeof result!=='object')continue;
    const total=safeCount(result.total);if(!total)continue;
    const key=JSON.stringify([materialId,blockId]),item=materials.get(materialId),block=item?.bodyBlocks?.find(block=>block.id===blockId&&['poll','quiz'].includes(block.type));
    const entry=entries.get(key)||{key,item,block,materialId,question:block?.question||'Удалённый вопрос',title:item?.title||`Удалённый материал (${materialId})`,total:0,correct:0,options:{}};
    entry.total+=total;entry.correct+=safeCount(result.correct);
    for(const [id,value]of Object.entries(result.options||{}))entry.options[id]=(entry.options[id]||0)+safeCount(value);
    entries.set(key,entry);
  }
  return [...entries.values()];
}
