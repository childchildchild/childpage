import {analyticsMetrics,summarizeMaterials} from './analytics-summary.js?v=20261204-common-period1';
import {collectAnswers} from './statistics-answers.js?v=20261204-review1';
import {safeCount} from './statistics-utils.js?v=20261204-review2';
import {column} from './statistics-xlsx.js?v=20261206-report-fill';
const metricNames={views:'Просмотры',videoStarts:'Запуски видео',storyClicks:'Переходы из сторис'};
const typeNames={article:'Статья',story:'Сторис',video:'Видео',cartoon:'Мультфильм',playlist:'Плейлист',audio:'Аудио',game:'Игра'};
const categoryNames={for_all:'Интересно всем',cartoons:'Мультики',games:'Игры',tales:'Сказки на ночь',new_year:'Новый год',creativity:'Творчество',help_ideas:'Полезные советы',techno:'Технологии',space:'Космос',history_russia:'История России',music:'Музыка',animals:'Животные',logic:'Логика',medicine:'Медицина'};
const stateNames={published:'Опубликован',draft:'Черновик',scheduled:'Запланирован',trashed:'В корзине'};
const deviceNames={mobile:'Телефон',tablet:'Планшет',desktop:'Компьютер',other:'Не определено'};
const systemName=value=>value==='Other'?'Не определено':value==='Yandex'?'Яндекс Браузер':value||'Не определено';
const date=value=>new Date(`${value}T00:00:00Z`);
const dayKey=value=>value.toISOString().slice(0,10);
const shift=(value,offset)=>{const result=date(value);result.setUTCDate(result.getUTCDate()+offset);return dayKey(result);};
const serial=value=>(date(value).getTime()-Date.UTC(1899,11,30))/86400000;
const dateText=value=>value.split('-').reverse().join('.');
const n=(value,style=4)=>({value,style});
const formula=(text,value,style=4)=>({formula:text,value,style});
const ref=(sheet,col,from,to)=>`'${sheet}'!$${column(col)}$${from}:$${column(col)}$${to}`;
const short=value=>value.length>28?`${value.slice(0,27)}…`:value;
const sum=values=>values.reduce((total,value)=>total+value,0);
function base(name,context,widths){
  const rows=new Map(),end=column(widths.length-1),sheet={name,widths,rows,merges:[`A1:${end}1`,`A2:${end}2`,`A3:${end}3`],heights:new Map([[1,40],[2,28],[3,36]]),tables:[],charts:[],freezeRows:5};
  rows.set(1,[{value:name==='Обзор'?'Статистика сайта «Детская страница»':name,style:1}]);rows.set(2,[{value:`${dateText(context.range.start)} — ${dateText(context.range.end)} · Москва`,style:7}]);
  rows.set(3,[{value:`${context.demonstration?'Демонстрационные данные. ':''}Сформировано ${new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'}).format(new Date(context.createdAt))} (МСК). ${name==='Обзор'?'Источник: статистика сайта «Детская страница».':''}`,style:2}]);return sheet;
}
function table(sheet,headerRow,headers,rows,emptyText='За выбранный период данных нет.'){
  sheet.rows.set(headerRow,headers.map(value=>({value,style:3})));sheet.heights.set(headerRow,34);
  rows.forEach((row,index)=>sheet.rows.set(headerRow+index+1,row));
  if(rows.length)sheet.tables.push({headerRow,endRow:headerRow+rows.length,headers});
  else{sheet.rows.set(headerRow+1,[{value:emptyText,style:2}]);sheet.merges.push(`A${headerRow+1}:${column(headers.length-1)}${headerRow+1}`);sheet.heights.set(headerRow+1,36);}
  return {first:headerRow+1,last:headerRow+rows.length,totalRow:headerRow+Math.max(1,rows.length)+1};
}
function bar(sheet,title,categories,values,sourceRef,anchor){if(values.some(value=>value>0))sheet.charts.push({type:'bar',title,categories:categories.map(short),series:[{name:title,values,ref:sourceRef}],anchor});}
function timeline(data,range,group){
  const recorded=Object.keys(data.days||{}).filter(key=>key<=range.end).sort(),first=recorded[0],last=recorded.at(-1),groups=new Map();if(!first||last<range.start)return [];
  for(let current=range.start<first?first:range.start;current<=last;current=shift(current,1)){
    const keyDate=date(current);if(group==='week')keyDate.setUTCDate(keyDate.getUTCDate()-(keyDate.getUTCDay()+6)%7);if(group==='month')keyDate.setUTCDate(1);
    const key=dayKey(keyDate),point=groups.get(key)||{start:current,end:current,views:0,videoStarts:0,storyClicks:0};point.end=current;
    const values=summarizeMaterials({days:{[current]:data.days?.[current]||{}}},{start:current,end:current}).totals;
    for(const metric of analyticsMetrics)point[metric]+=values[metric];groups.set(key,point);
  }
  return [...groups.values()];
}
export function buildStatisticsWorkbook({data,items,range,settings={},createdAt=new Date().toISOString(),demonstration=false}){
  const selected=summarizeMaterials(data,range);if(!selected.valid)throw new Error('Выберите корректный период перед скачиванием статистики.');
  const context={range,createdAt,demonstration},map=new Map(items.map(item=>[item.id,item])),duration=Math.round((date(range.end)-date(range.start))/86400000)+1,previousRange={start:shift(range.start,-duration),end:shift(range.start,-1)},first=Object.keys(data.days||{}).sort()[0],previousAvailable=Boolean(first&&previousRange.start>=first),compare=Boolean(settings.compare),previous=compare&&previousAvailable?summarizeMaterials(data,previousRange):null;
  const materials=base('Материалы',context,[52,20,24,20,17,19,23,22,25,...(compare?[18,20,23]:[])]),materialRows=[...selected.counts].filter(([,counts])=>analyticsMetrics.some(metric=>counts[metric]>0)).map(([id,counts])=>({id,item:map.get(id),counts})).sort((a,b)=>b.counts.views-a.counts.views||(a.item?.title||a.id).localeCompare(b.item?.title||b.id,'ru'));
  const materialHeaders=['Материал','Тип','Раздел','Статус','Просмотры','Запуски видео','Переходы из сторис','Возраст','Идентификатор',...(compare?['Просмотры ранее','Запуски видео ранее','Переходы из сторис ранее']:[])];
  const materialTable=table(materials,5,materialHeaders,materialRows.map(({id,item,counts})=>[item?.title||'Материал удалён',typeNames[item?.type]||'Неизвестен',categoryNames[item?.category]||item?.category||'Не указан',item?stateNames[item.status]||'Неизвестен':'Удалён',...analyticsMetrics.map(metric=>n(counts[metric])),item?.ages?.map(age=>({'0-3':'0–3 года','4-12':'4–12 лет','13+':'От 13 лет'}[age]||age)).join(', ')||'Не указан',id,...(compare?analyticsMetrics.map(metric=>previous?n(previous.counts.get(id)?.[metric]||0):'Нет истории'):[])]));
  const materialTotals=['Всего','','','',...analyticsMetrics.map((metric,index)=>formula(materialRows.length?`SUM(${column(index+4)}${materialTable.first}:${column(index+4)}${materialTable.last})`:'0',selected.totals[metric],8))];materials.rows.set(materialTable.totalRow,materialTotals);
  materials.hiddenColumns=[8];materials.freezeColumns=1;
  const leadingMaterials=materialRows.slice(0,10);bar(materials,'Топ-10 материалов по просмотрам',leadingMaterials.map(row=>row.item?.title||'Материал удалён'),leadingMaterials.map(row=>row.counts.views),ref('Материалы',4,6,5+leadingMaterials.length),{col:0,row:materialTable.totalRow+3,cols:8});
  const devices=base('Устройства',context,[25,24,26,22,18]),deviceMap=new Map();
  for(const [key,rows]of Object.entries(data.devices||{}))if(key>=range.start&&key<=range.end)for(const row of Object.values(rows)){
    const count=safeCount(row.count);if(!count)continue;const key=JSON.stringify([row.type,row.os,row.browser]),current=deviceMap.get(key)||{...row,count:0};current.count+=count;deviceMap.set(key,current);
  }
  const deviceRows=[...deviceMap.values()].sort((a,b)=>b.count-a.count),deviceTotal=sum(deviceRows.map(row=>row.count)),deviceFooter=6+Math.max(1,deviceRows.length);
  const deviceTable=table(devices,5,['Тип устройства','Система','Браузер','Открытий страниц','Доля'],deviceRows.map((row,index)=>[deviceNames[row.type]||'Не определено',systemName(row.os),systemName(row.browser),n(row.count),formula(`IF($D$${deviceFooter}=0,0,D${index+6}/$D$${deviceFooter})`,deviceTotal?row.count/deviceTotal:0,5)]));
  devices.rows.set(deviceTable.totalRow,['Всего','','',formula(deviceRows.length?`SUM(D6:D${deviceTable.last})`:'0',deviceTotal,8)]);
  devices.rows.set(deviceTable.totalRow+2,[{value:'Открытия страниц — не число уникальных посетителей. Система определяется по данным браузера.',style:2}]);devices.merges.push(`A${deviceTable.totalRow+2}:E${deviceTable.totalRow+2}`);devices.heights.set(deviceTable.totalRow+2,36);
  let deviceAggregateRow=deviceTable.totalRow+5;
  for(const [field,title]of [['os','Системы'],['type','Типы устройств'],['browser','Браузеры']]){
    const groups=new Map();for(const row of deviceRows){const name=field==='type'?(deviceNames[row.type]||'Не определено'):systemName(row[field]);groups.set(name,(groups.get(name)||0)+row.count);}
    const sorted=[...groups].sort((a,b)=>b[1]-a[1]);
    if(sorted.length){
      const header=deviceAggregateRow,sourceColumn={type:'A',os:'B',browser:'C'}[field];
      devices.rows.set(header,[{value:title,style:3},{value:'Открытий',style:3},{value:'Доля',style:3}]);devices.heights.set(header,34);
      sorted.forEach(([name,count],index)=>{const row=header+index+1;devices.rows.set(row,[name,formula(`SUMIF(${sourceColumn}$6:${sourceColumn}$${deviceTable.last},A${row},D$6:D$${deviceTable.last})`,count),formula(`IF($D$${deviceTable.totalRow}=0,0,B${row}/$D$${deviceTable.totalRow})`,deviceTotal?count/deviceTotal:0,5)]);});
      const chartRow=header+sorted.length+2;
      bar(devices,title,sorted.map(row=>row[0]),sorted.map(row=>row[1]),ref('Устройства',1,header+1,header+sorted.length),{col:0,row:chartRow,cols:5});deviceAggregateRow=chartRow+21;
    }
  }
  const answers=base('Ответы',context,[42,52,25,22,16,22,18,24,24]),answerEntries=collectAnswers(selected.days,items).sort((a,b)=>b.total-a.total||a.question.localeCompare(b.question,'ru'));
  const answerTable=table(answers,5,['Материал','Вопрос','Тип','Статус','Ответов','Правильных ответов','Точность','ID материала','ID вопроса'],answerEntries.map((entry,index)=>[entry.title,entry.question,entry.block?.type==='quiz'?'Мини-викторина':entry.block?'Опрос':'Вопрос удалён',entry.item?stateNames[entry.item.status]||'Неизвестен':'Материал удалён',n(entry.total),entry.block?.type==='quiz'?n(entry.correct):entry.block?'Не применяется':'Нет данных',entry.block?.type==='quiz'?formula(`IF(E${index+6}=0,0,F${index+6}/E${index+6})`,entry.total?entry.correct/entry.total:0,5):'Не применяется',entry.materialId,entry.block?.id||JSON.parse(entry.key)[1]]));
  const answerTotal=sum(answerEntries.map(entry=>entry.total));answers.rows.set(answerTable.totalRow,['Всего','','','',formula(answerEntries.length?`SUM(E6:E${answerTable.last})`:'0',answerTotal,8)]);
  let answerDetailRow=answerTable.totalRow+3;
  function answerBand(row,text,style=7,height=36){answers.rows.set(row,[{value:text,style}]);answers.merges.push(`A${row}:G${row}`);answers.heights.set(row,height);}
  if(!answerEntries.length)answerBand(answerDetailRow,'Ответов на варианты за выбранный период нет.',2);
  for(let questionIndex=0;questionIndex<answerEntries.length;questionIndex++){
    const entry=answerEntries[questionIndex],options=entry.block?.options||[],known=new Set(options.map(option=>option.id));
    answerBand(answerDetailRow,`${questionIndex+1}. ${entry.question}`,7,40);
    answerBand(answerDetailRow+1,`${entry.title} · ${entry.block?.type==='quiz'?'Мини-викторина':entry.block?'Опрос':'Вопрос удалён'} · Всего ответов: ${entry.total.toLocaleString('ru-RU')}`,2);
    const header=answerDetailRow+2;answers.rows.set(header,[{value:'Вариант ответа',style:3},null,null,{value:'Ответов',style:3},{value:'Доля',style:3},{value:'Правильный вариант',style:3},null,{value:'ID варианта',style:3}]);answers.merges.push(`A${header}:C${header}`,`F${header}:G${header}`);answers.heights.set(header,34);
    const variants=[...options.map(option=>({...option,count:safeCount(entry.options[option.id])})),...Object.entries(entry.options).filter(([id])=>!known.has(id)).map(([id,count])=>({id,text:'Удалённый вариант ответа',count:safeCount(count)}))];
    const unassigned=Math.max(0,entry.total-sum(variants.map(option=>option.count)));if(unassigned)variants.push({id:'',text:'Без сохранённого варианта',count:unassigned});
    variants.forEach((option,index)=>{
      const row=header+index+1,style=index%2?10:0,correct=entry.block?.type==='quiz'?(known.has(option.id)?option.id===entry.block.correctOptionId?'Да':'Нет':'Нет данных'):'Не применяется';
      answers.rows.set(row,[{value:option.text,style},{value:null,style},{value:null,style},n(option.count),formula(`IF($E$${questionIndex+6}=0,0,D${row}/$E$${questionIndex+6})`,entry.total?option.count/entry.total:0,5),{value:correct,style},null,option.id]);answers.merges.push(`A${row}:C${row}`,`F${row}:G${row}`);answers.heights.set(row,Math.max(28,Math.ceil(option.text.length/80)*18));
    });
    answerDetailRow=header+variants.length+3;
  }
  answerBand(answerDetailRow,'Правильный вариант указан по текущей версии вопроса. Удалённые варианты и ответы без сохранённого варианта учитываются отдельно.',2,40);
  answers.hiddenColumns=[7,8];answers.freezeColumns=1;
  const leadingAnswers=answerEntries.slice(0,10);bar(answers,'Топ-10 вопросов по ответам',leadingAnswers.map(entry=>entry.question),leadingAnswers.map(entry=>entry.total),ref('Ответы',4,6,5+leadingAnswers.length),{col:0,row:answerDetailRow+3,cols:7});
  const overview=base('Динамика',context,[28,20,21,24,37,...(compare?[20,21,23]:[])]);
  overview.rows.set(5,['Показатель','За выбранный период','Предыдущий период','Изменение','Что означает'].map(value=>({value,style:3})));overview.heights.set(5,34);
  const meanings={views:'Открытия страниц материалов, включая повторные.',videoStarts:'Начало просмотра видео, а не число досмотров.',storyClicks:'Переходы по ссылке из сторис к материалу.'};
  analyticsMetrics.forEach((metric,index)=>{const previousValue=previous?.totals[metric],row=index+6;overview.rows.set(row,[metricNames[metric],formula(`'Материалы'!${column(index+4)}${materialTable.totalRow}`,selected.totals[metric],8),compare?(previous?n(previousValue):'Нет истории'):'Не включено',compare&&previous?previousValue?formula(`(B${row}-C${row})/C${row}`,(selected.totals[metric]-previousValue)/previousValue,5):selected.totals[metric]?'Ранее — 0':'Без изменений':compare?'Нет истории':'Не включено',meanings[metric]]);});
  overview.rows.set(9,['Ответы на опросы и викторины',formula(`'Ответы'!E${answerTable.totalRow}`,answerTotal,8),'Не сравнивается',null,'Все сохранённые ответы за период.']);overview.rows.set(10,['Открытия страниц сайта',formula(`'Устройства'!D${deviceTable.totalRow}`,deviceTotal,8),'Не сравнивается',null,'Одно устройство может открыть несколько страниц.']);
  const points=timeline(data,range,settings.group||'day'),timelineHeaders=['Начало интервала','Конец интервала',...analyticsMetrics.map(metric=>metricNames[metric]),...(compare?analyticsMetrics.map(metric=>`${metricNames[metric]} ранее`):[])];
  overview.rows.set(12,[{value:`Динамика ${settings.group==='week'?'по неделям':settings.group==='month'?'по месяцам':'по дням'}`,style:7}]);
  const pointPrevious=points.map(point=>{const start=shift(point.start,-duration),end=shift(point.end,-duration);return first&&start>=first?summarizeMaterials(data,{start,end}).totals:null;});
  const pointTable=table(overview,13,timelineHeaders,points.map((point,index)=>[n(serial(point.start),6),n(serial(point.end),6),...analyticsMetrics.map(metric=>n(point[metric])),...(compare?analyticsMetrics.map(metric=>pointPrevious[index]?n(pointPrevious[index][metric]):'Нет истории'):[])]),'За выбранный период нет сохранённой истории графика.');
  for(let index=0;index<analyticsMetrics.length;index++){
    const metric=analyticsMetrics[index];if(!points.length||!points.some(point=>point[metric]>0)&&!(compare&&pointPrevious.some(point=>point?.[metric]>0)))continue;
    const series=[{name:metricNames[metric],values:points.map(point=>point[metric]),ref:ref('Динамика',index+2,pointTable.first,pointTable.last)}];
    if(compare&&pointPrevious.some(point=>point!==null))series.push({name:'Предыдущий период',values:pointPrevious.map(point=>point?point[metric]:null),ref:ref('Динамика',index+5,pointTable.first,pointTable.last),previous:true});
    overview.charts.push({type:'line',title:metricNames[metric],categories:points.map(point=>serial(point.start)),dateRef:ref('Динамика',0,pointTable.first,pointTable.last),series,anchor:{col:0,row:pointTable.totalRow+5+index*21,cols:timelineHeaders.length}});
  }
  if(compare){overview.rows.set(pointTable.totalRow+2,[{value:`Предыдущий период: ${dateText(previousRange.start)} — ${dateText(previousRange.end)}. «Нет истории» означает, что данные не сохранились; это не ноль.`,style:2}]);overview.merges.push(`A${pointTable.totalRow+2}:E${pointTable.totalRow+2}`);overview.heights.set(pointTable.totalRow+2,36);}
  const summary=base('Сводка',context,Array(9).fill(12));summary.freezeRows=3;summary.orientation='portrait';summary.fitToHeight=1;summary.hyperlinks=[];
  summary.heights.set(1,32);summary.heights.set(2,22);summary.heights.set(3,28);for(const row of [4,8,9,13,14,18,25])summary.heights.set(row,8);
  summary.rows.set(1,[{value:'Статистика сайта «Детская страница»',style:1}]);
  function merged(row,from,to,value,style,height=28){
    const cells=summary.rows.get(row)||[];for(let index=from;index<=to;index++)cells[index]={value:index===from?value:null,style};summary.rows.set(row,cells);summary.merges.push(`${column(from)}${row}:${column(to)}${row}`);summary.heights.set(row,height);
  }
  const cards=[
    ['Открытия страниц',formula(`'Устройства'!D${deviceTable.totalRow}`,deviceTotal,12),'По данным раздела «Устройства».'],
    ['Просмотры материалов',formula(`'Материалы'!E${materialTable.totalRow}`,selected.totals.views,12),'Статьи, видео, игры и другие материалы.'],
    ['Запуски видео',formula(`'Материалы'!F${materialTable.totalRow}`,selected.totals.videoStarts,12),'Начало просмотра, а не досмотры.'],
    ['Переходы из сторис',formula(`'Материалы'!G${materialTable.totalRow}`,selected.totals.storyClicks,12),'Переходы по ссылке из сторис.'],
    ['Ответы',formula(`'Ответы'!E${answerTable.totalRow}`,answerTotal,12),'Опросы и мини-викторины.'],
    ['Материалов в отчёте',formula(materialRows.length?`COUNTA('Материалы'!A6:A${materialTable.last})`:'0',materialRows.length,12),'Строки листа «Материалы», включая удалённые.'],
  ];
  cards.forEach(([label,value,note],index)=>{
    const row=index<3?5:10,from=index%3*3,to=from+2;
    merged(row,from,to,label,11,24);merged(row+1,from,to,value.value,12,36);
    summary.rows.get(row+1)[from]=value;merged(row+2,from,to,note,13,28);
  });
  merged(15,0,8,'Подробности отчёта',7,22);
  for(const [index,name]of ['Материалы','Устройства','Ответы'].entries()){
    const col=index*3;merged(16,col,col+2,`${name} →`,14,24);summary.hyperlinks.push({ref:`${column(col)}16`,location:`'${name}'!A1`});
  }
  merged(17,0,8,'Динамика и сравнение периодов →',14,24);summary.hyperlinks.push({ref:'A17',location:"'Динамика'!A1"});
  if(compare){
    merged(19,0,8,'Сравнение с предыдущим периодом',7,22);
    merged(20,0,2,'Показатель',3);merged(20,3,4,'Сейчас',3);merged(20,5,6,'Ранее',3);merged(20,7,8,'Изменение',3);
    analyticsMetrics.forEach((metric,index)=>{const row=21+index,sourceRow=6+index;merged(row,0,2,metricNames[metric],0);merged(row,3,4,selected.totals[metric],4);summary.rows.get(row)[3]=formula(`'Динамика'!B${sourceRow}`,selected.totals[metric]);merged(row,5,6,previous?previous.totals[metric]:'Нет истории',previous?4:2);if(previous)summary.rows.get(row)[5]=formula(`'Динамика'!C${sourceRow}`,previous.totals[metric]);const change=overview.rows.get(sourceRow)[3];merged(row,7,8,change?.value??change,typeof change==='object'?5:2);if(change?.formula)summary.rows.get(row)[7]=formula(`'Динамика'!D${sourceRow}`,change.value,5);});
    for(const row of [20,21,22,23])summary.heights.set(row,row===20?24:22);
    merged(24,0,8,`${dateText(previousRange.start)} — ${dateText(previousRange.end)}. «Нет истории» означает, что сравнение пока недоступно.`,2,26);
  }
  const metric=analyticsMetrics.includes(settings.metric)?settings.metric:'views',chart=overview.charts.find(chart=>chart.title===metricNames[metric]);
  if(chart)summary.charts.push({...chart,title:`Динамика: ${metricNames[metric].toLocaleLowerCase('ru')}`,anchor:{col:0,row:compare?25:18,cols:9,rows:12}});
  else merged(compare?27:20,0,8,'За выбранный период нет сохранённых данных для графика.',2,36);
  const ending=compare?39:32;summary.heights.set(ending-1,8);
  merged(ending,0,8,'Все показатели относятся к выбранному периоду. Открытия страниц и просмотры не являются числом уникальных посетителей.',2,28);
  for(const sheet of [overview,materials,devices,answers]){
    sheet.hyperlinks=[{ref:'A4',location:"'Сводка'!A1"}];sheet.rows.set(4,[{value:'← К сводке',style:14}]);
  }
  return {sheets:[summary,overview,materials,devices,answers],totals:selected.totals,filename:`Детская страница — статистика ${range.start} — ${range.end}.xlsx`,createdAt};
}
