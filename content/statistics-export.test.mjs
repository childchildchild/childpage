import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildStatisticsWorkbook} from '../dist/admin/statistics-export-data.js';
import {createXlsx} from '../dist/admin/statistics-xlsx.js';

const range={start:'2026-11-02',end:'2026-11-03'},createdAt='2026-12-04T09:00:00Z';
const items=[{id:'one',title:'=HYPERLINK("https://example.invalid","<Материал & название>")',type:'article',status:'published',category:'animals',ages:['4-12'],bodyBlocks:[{id:'quiz',type:'quiz',question:'Кто живёт в лесу?',options:[{id:'a',text:'Лиса'},{id:'b',text:'Кит'}]},{id:'poll',type:'poll',question:'Что нравится?',options:[{id:'c',text:'Игры'}]}]}];
const data={days:{'2026-10-31':{one:{views:5}},'2026-11-01':{one:{views:5}},'2026-11-02':{one:{views:12,videoStarts:4,storyClicks:2,interactions:{quiz:{total:4,correct:3,options:{a:3,b:1}},poll:{total:2,options:{c:2}}}},removed:{views:3}},'2026-11-03':{one:{views:8,interactions:{quiz:{total:1,correct:1,options:{a:1}}}}},'2026-12-01':{one:{views:9000}}},devices:{'2026-11-02':{x:{type:'mobile',os:'Android',browser:'Chrome',count:6}},'2026-11-03':{x:{type:'mobile',os:'Android',browser:'Chrome',count:4},y:{type:'tablet',os:'iPadOS',browser:'Safari',count:2}},'2026-12-01':{x:{type:'desktop',os:'Windows',browser:'Edge',count:999}}},searches:{secret:'SEARCH_MUST_NEVER_APPEAR'}};
const build=(overrides={})=>buildStatisticsWorkbook({data,items,range,settings:{compare:true,group:'day'},createdAt,...overrides});
const value=cell=>cell?.value??cell;
function unzip(bytes){
  const buffer=Buffer.from(bytes),entries=new Map();let offset=0;
  while(buffer.readUInt32LE(offset)===0x04034b50){const size=buffer.readUInt32LE(offset+18),length=buffer.readUInt16LE(offset+26),extra=buffer.readUInt16LE(offset+28),name=buffer.toString('utf8',offset+30,offset+30+length),start=offset+30+length+extra;entries.set(name,buffer.toString('utf8',start,start+size));offset=start+size;}
  return entries;
}
async function palette(){const css=await readFile(new URL('../dist/tokens.css',import.meta.url),'utf8'),result={font:'Arial'};for(const [name,token]of Object.entries({accent:'accent',text:'text',muted:'text-muted',white:'white',surface:'surface',danger:'danger'})){let color=css.match(new RegExp(`--color-${token}:\\s*(#[a-f\\d]+)`,'i'))[1];if(color.length===4)color='#'+[...color.slice(1)].map(char=>char+char).join('');result[name]=color;}return result;}

test('a summary and four detailed worksheets reconcile the inclusive period without search',()=>{
  const book=build(),[summary,overview,materials,devices,answers]=book.sheets;
  assert.deepEqual(book.sheets.map(sheet=>sheet.name),['Сводка','Динамика','Материалы','Устройства','Ответы']);
  assert.equal(summary.rows.get(6)[0].value,12);assert.equal(summary.rows.get(6)[3].value,23);assert.equal(summary.rows.get(6)[6].value,4);
  assert.equal(summary.rows.get(11)[0].value,2);assert.equal(summary.rows.get(11)[3].value,7);assert.equal(summary.rows.get(11)[6].value,2);
  assert.equal(summary.hyperlinks.length,4);assert.equal(summary.freezeRows,3);
  assert.equal(overview.rows.get(6)[1].value,23);assert.equal(overview.rows.get(6)[2].value,10);assert.equal(overview.rows.get(6)[3].value,1.3);
  assert.equal(overview.rows.get(9)[1].value,7);assert.equal(overview.rows.get(10)[1].value,12);
  assert.equal(materials.rows.get(6)[0],items[0].title);assert.equal(materials.rows.get(7)[3],'Удалён');
  assert.equal(devices.rows.get(6)[3].value,10);assert.equal(devices.rows.get(6)[4].value,10/12);
  assert.equal(answers.rows.get(6)[6].value,.8);assert.equal(answers.rows.get(7)[6],'Не применяется');
  assert.equal(overview.charts.length,3);assert.equal(overview.charts[0].series[1].previous,true);
  assert.equal(JSON.stringify(book,(_,v)=>v instanceof Map?[...v]:v).includes('SEARCH_MUST_NEVER_APPEAR'),false);
});
test('empty data and unavailable comparisons stay distinct from zero',()=>{
  const empty=build({data:{},items:[]});for(const sheet of empty.sheets){assert.equal(sheet.charts.length,0);assert.equal(sheet.tables.length,0);}
  assert.equal(empty.sheets[1].rows.get(6)[2],'Нет истории');assert.equal(empty.sheets[1].rows.get(6)[1].value,0);
  const limited=build({data:{days:{'2026-11-03':{one:{views:10}}}}});assert.equal(limited.sheets[1].charts[0].series.length,1);
  assert.throws(()=>build({range:{start:'2026-11-04',end:'2026-11-02'}}));assert.throws(()=>build({range:{start:'2026-02-30',end:'2026-11-02'}}));
});

test('answer details include unchosen options and a correct-option label',()=>{
  const withZero=items.map(item=>({...item,bodyBlocks:item.bodyBlocks.map(block=>block.id==='quiz'?{...block,correctOptionId:'a',options:[...block.options,{id:'zero',text:'Вариант без ответов'}]}:block)}));
  const answers=build({items:withZero}).sheets.find(sheet=>sheet.name==='Ответы');
  const zero=[...answers.rows.values()].find(cells=>value(cells[0])==='Вариант без ответов');
  assert.ok(zero);assert.equal(zero[3].value,0);assert.equal(zero[4].value,0);assert.equal(value(zero[5]),'Нет');
});

test('a zero current period still charts the available previous period',()=>{
  const zero=build({data:{days:{'2026-10-31':{one:{views:5}},'2026-11-01':{one:{views:5}},'2026-11-02':{},'2026-11-03':{}}}});
  const chart=zero.sheets.find(sheet=>sheet.name==='Динамика').charts[0];assert.equal(chart.series.length,2);assert.deepEqual(chart.series[0].values,[0,0]);assert.deepEqual(chart.series[1].values,[5,5]);
});
test('all material rows are exported, with no 50-row pagination limit',()=>{
  const rows=Object.fromEntries(Array.from({length:2000},(_,i)=>[`id${i}`,{views:i+1}])),book=build({data:{days:{'2026-11-02':rows}},items:[],settings:{group:'month'}}),sheet=book.sheets[2];
  assert.equal(sheet.tables[0].endRow,2005);assert.equal(sheet.rows.get(2006)[4].value,2001000);assert.equal(book.sheets[1].charts[0].categories.length,1);
});
test('table fills use explicit matching foreground and background colors on every sheet',async()=>{
  const colors=await palette(),files=unzip(await createXlsx(build().sheets,{palette:colors,createdAt}));
  const styles=files.get('xl/styles.xml'),differential=styles.match(/<dxfs[^>]*>(.*?)<\/dxfs>/)[1];
  // Excel table styles can use bgColor for a solid differential fill. Indexed 64
  // resolves to a system color and made alternate rows black in Excel.
  assert.doesNotMatch(styles,/<bgColor indexed=/);
  for(const tone of ['accent','surface']){
    const rgb='FF'+colors[tone].slice(1).toUpperCase();
    assert.ok(differential.includes(`<fgColor rgb="${rgb}"/><bgColor rgb="${rgb}"/>`));
  }
  const tables=[...files].filter(([name])=>/^xl\/tables\/table\d+\.xml$/.test(name));
  assert.ok(tables.length>=4);
  for(const [,table]of tables)assert.match(table,/<tableStyleInfo name="StatisticsStyle"/);
});

test('native XLSX parts, numeric dates, formulas, charts and safe text',async()=>{
  const book=build(),bytes=await createXlsx(book.sheets,{palette:await palette(),createdAt}),files=unzip(bytes),all=[...files.values()].join('\n');
  assert.equal(files.get('xl/workbook.xml').match(/<sheet /g).length,5);assert.equal([...files.keys()].filter(name=>/^xl\/charts\/chart\d+\.xml$/.test(name)).length,9);
  assert.match(files.get('xl/worksheets/sheet3.xml'),/t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/);
  assert.match(files.get('xl/worksheets/sheet2.xml'),/<c r="A14" s="6"><v>\d+<\/v>/);
  assert.match(files.get('xl/worksheets/sheet1.xml'),/orientation="portrait" fitToWidth="1" fitToHeight="1"/);
  assert.match(files.get('xl/worksheets/sheet1.xml'),/location="&apos;Материалы&apos;!A1"/);
  assert.match(files.get('xl/worksheets/sheet3.xml'),/xSplit="1" ySplit="5"/);
  assert.match(files.get('xl/worksheets/sheet3.xml'),/min="9" max="9"[^>]+hidden="1"/);
  for(const sheet of book.sheets)for(const chart of sheet.charts)assert.ok(chart.anchor.col+chart.anchor.cols<=sheet.widths.length);
  assert.doesNotMatch(all,/SEARCH_MUST_NEVER_APPEAR|TargetMode="External"|NaN|undefined|#DIV\/0!|#REF!/);
  assert.match(files.get('xl/charts/chart1.xml'),/prstDash val="dash"/);
  const dir=join(tmpdir(),'kidspage-statistics-export-qa');await mkdir(dir,{recursive:true});await writeFile(join(dir,'statistics.xlsx'),bytes);await writeFile(join(dir,'empty.xlsx'),await createXlsx(build({data:{},items:[]}).sheets,{palette:await palette(),createdAt}));console.log(`XLSX QA: ${dir}`);
});
