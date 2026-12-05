import assert from 'node:assert/strict';
import test from 'node:test';
import {answerPieData,pieData} from '../dist/admin/statistics-pie.js';

test('pie percentages cover all categories, including zero and invalid counts',()=>{
  const pie=pieData([{label:'Phone',value:3},{label:'Desktop',value:1},{label:'Tablet',value:0},{label:'Bad',value:-1},{label:'Invalid',value:Infinity}]);
  assert.equal(pie.total,4);assert.deepEqual(pie.segments.map(row=>row.percent),[75,25,0,0,0]);
  assert.equal(pieData([{label:'Empty',value:0}]).segments[0].percent,0);
});

test('answer pies retain deleted choices and unassigned responses without losing votes',()=>{
  const rows=answerPieData({total:10,block:{options:[{id:'one',text:'One'},{id:'two',text:'Two'}]},options:{one:4,old:3}});
  assert.deepEqual(rows.map(row=>row.value),[4,0,3,3]);assert.equal(pieData(rows).total,10);
  assert.equal(rows[2].label,'Удалённые варианты ответа');assert.equal(rows[3].label,'Без сохранённого варианта');
  const deleted=answerPieData({total:5,options:{old:5}});assert.equal(deleted.length,1);assert.equal(pieData(deleted).total,5);
});
