import {mountSelects,syncSelects} from './ui.js?v=20261204-chart4';
import {titleButton,makeTable,appendRow,listFooter,pageSize,safeCount} from './statistics-utils.js?v=20261204-review2';
const el=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls||'';if(text)node.textContent=text;return node;};
const number=value=>value.toLocaleString('ru-RU');
const typeNames={desktop:'Компьютер',mobile:'Телефон',tablet:'Планшет',other:'Не определено'};
const display=value=>value==='Other'?'Не определено':value==='Yandex'?'Яндекс Браузер':value;
const select=(caption,values,controls,change)=>{
  const label=el('label','analytics-chart-field',caption),input=el('select');input.setAttribute('aria-label',caption);
  input.dataset.uiState='statistics';
  for(const [value,title]of values){const option=el('option','',title);option.value=value;input.append(option);}
  input.addEventListener('change',change);label.append(input);controls.append(label);return input;
};
export function createSiteReports(data,today,options={}){
  let range={start:today,end:today},onlyEmpty=Boolean(options.state?.onlyEmpty),cleanup=null,active=options.active===undefined?'all':options.active,searchLimit=pageSize,deviceLimit=pageSize,cachedKey='',queries=new Map(),deviceRows=[];
  const root=el('div','site-analytics-reports');
  const search=el('section','analytics-interactions'),searchTitle=el('h2','publication-title','Поиск на сайте');
  const controls=el('div','analytics-chart-controls site-search-controls'),query=el('input','select-trigger');query.type='search';query.placeholder='Фильтровать список';query.setAttribute('aria-label','Фильтровать записанные поисковые запросы');
  const queryLabel=el('label','analytics-chart-field','Фильтр по запросам');queryLabel.append(query);controls.append(queryLabel);query.addEventListener('input',change);
  const order=select('Сортировка',[['count','Чаще ищут'],['empty','Больше пустых выдач']],controls,change);
  const emptyToggle=el('button','secondary action-button','Только без результатов');emptyToggle.type='button';emptyToggle.setAttribute('aria-pressed',String(onlyEmpty));emptyToggle.title='Показать запросы, по которым хотя бы один раз ничего не нашлось';emptyToggle.addEventListener('click',()=>{onlyEmpty=!onlyEmpty;emptyToggle.setAttribute('aria-pressed',String(onlyEmpty));change();});controls.append(emptyToggle);
  const searchList=el('div','site-report-list'),searchEmpty=el('p','analytics-empty'),searchHelp=el('p','analytics-note','Здесь запросы из поиска на сайте. Он ищет названия и описания опубликованных материалов, кроме сторис. Запрос от двух символов учитывается после короткой паузы, Enter или закрытия поиска. «Без результатов» — сколько раз ничего не нашлось.');search.append(searchTitle,searchHelp,controls,searchList,searchEmpty);
  const devices=el('section','analytics-interactions'),deviceTitle=el('h2','publication-title','Устройства'),deviceNote=el('p','analytics-note','Показаны открытия страниц по устройствам.');
  const deviceControls=el('div','analytics-chart-controls');
  const allRows=Object.values(data.devices||{}).flatMap(rows=>Object.values(rows));
  const type=select('Тип устройства',[['all','Все устройства'],...Object.entries(typeNames).filter(([id])=>allRows.some(row=>row.type===id))],deviceControls,change);
  const os=select('Система',[['all','Все системы'],...[...new Set(allRows.map(row=>row.os))].sort().map(value=>[value,display(value)])],deviceControls,change);
  const browser=select('Браузер',[['all','Все браузеры'],...[...new Set(allRows.map(row=>row.browser))].sort().map(value=>[value,display(value)])],deviceControls,change);
  const group=select('Показать',[['os','По системам'],['type','По типам устройств'],['browser','По браузерам']],deviceControls,change);
  const deviceQuery=el('input','select-trigger');deviceQuery.type='search';deviceQuery.placeholder='Найти устройство';deviceQuery.setAttribute('aria-label','Найти устройство, систему или браузер');deviceQuery.addEventListener('input',change);const deviceQueryLabel=el('label','analytics-chart-field','Поиск');deviceQueryLabel.append(deviceQuery);deviceControls.append(deviceQueryLabel);
  const advanced=el('details','editor-options statistics-report-filters'),advancedTitle=el('summary'),advancedFields=el('div','analytics-chart-controls');
  advancedTitle.append(el('span','','Фильтры'),el('i','ph-bold ph-caret-down'));
  advancedFields.append(type.closest('label'),os.closest('label'),browser.closest('label'),deviceQueryLabel);
  advanced.append(advancedTitle,advancedFields);
  const deviceList=el('div','site-report-list'),deviceEmpty=el('p','analytics-empty');devices.append(deviceTitle,deviceNote,deviceControls,advanced,deviceList,deviceEmpty);root.append(search,devices);
  function change(event){searchLimit=deviceLimit=pageSize;render();options.onStateChange?.(getState(),{push:event?.type!=='input'});}
  function getState(){return {query:query.value,order:order.value,onlyEmpty,type:type.value,os:os.value,browser:browser.value,group:group.value,deviceQuery:deviceQuery.value,searchPage:searchLimit/pageSize,devicePage:deviceLimit/pageSize};}
  function setState(value={}){query.value=typeof value.query==='string'?value.query:'';deviceQuery.value=typeof value.deviceQuery==='string'?value.deviceQuery:'';onlyEmpty=Boolean(value.onlyEmpty);emptyToggle.setAttribute('aria-pressed',String(onlyEmpty));for(const [name,input]of Object.entries({order,type,os,browser,group})){const chosen=value[name];input.value=[...input.options].some(option=>option.value===chosen)?chosen:input.options[0].value;}searchLimit=(Number.isInteger(value.searchPage)&&value.searchPage>0?value.searchPage:1)*pageSize;deviceLimit=(Number.isInteger(value.devicePage)&&value.devicePage>0?value.devicePage:1)*pageSize;syncSelects();render();}
  function render(){
    const nextKey=`${range.start}|${range.end}`;
    if(nextKey!==cachedKey){cachedKey=nextKey;queries=new Map();deviceRows=[];
      for(const [date,rows]of Object.entries(data.searches||{}))if(date>=range.start&&date<=range.end)for(const value of Object.values(rows)){
        if(typeof value.query!=='string')continue;const current=queries.get(value.query)||{query:value.query,count:0,empty:0};current.count+=safeCount(value.count);current.empty+=safeCount(value.empty);queries.set(value.query,current);
      }
      for(const [date,rows]of Object.entries(data.devices||{}))if(date>=range.start&&date<=range.end)deviceRows.push(...Object.values(rows));
    }
    if(active==='search'||active==='all')renderSearch();if(active==='devices'||active==='all')renderDevices();
  }
  function renderSearch(){
    const term=query.value.trim().toLocaleLowerCase('ru-RU');
    controls.hidden=!queries.size;
    const found=[...queries.values()].filter(row=>(!onlyEmpty||row.empty>0)&&row.query.includes(term)).sort((a,b)=>b[order.value]-a[order.value]||a.query.localeCompare(b.query,'ru'));
    searchLimit=Math.min(searchLimit,Math.max(pageSize,Math.ceil(found.length/pageSize)*pageSize));
    searchList.replaceChildren();if(found.length){const {table,body}=makeTable('Поисковые запросы',[['Запрос'],['Поисков','statistics-number'],['Без результатов','statistics-number']]);for(const value of found.slice(searchLimit-pageSize,searchLimit))appendRow(body,[[titleButton(value.query)],[number(value.count),'statistics-number'],[number(value.empty),`statistics-number${value.empty?' site-report-warning':''}`]]);searchList.append(table,listFooter(searchLimit/pageSize,found.length,page=>{searchLimit=page*pageSize;renderSearch();options.onStateChange?.(getState(),{push:true});}));}
    searchEmpty.hidden=found.length>0;searchEmpty.textContent=!range.start||!range.end?'Выберите корректный период сверху.':queries.size?onlyEmpty?'Запросов без результатов за этот период нет. Отключите фильтр, чтобы увидеть остальные.':term?'Такого запроса в статистике нет. Очистите фильтр или выберите другой период.':'По выбранным условиям запросов нет.':'За выбранный период запросов пока нет. Попробуйте поиск на сайте и обновите статистику.';
  }
  function renderDevices(){
    const groups=new Map();let total=0;
    deviceControls.hidden=!deviceRows.length;advanced.hidden=!deviceRows.length;deviceNote.hidden=!deviceRows.length;
    for(const value of deviceRows){
      if((type.value!=='all'&&value.type!==type.value)||(os.value!=='all'&&value.os!==os.value)||(browser.value!=='all'&&value.browser!==browser.value))continue;
      const name=(group.value==='type'?typeNames[value.type]:display(value[group.value]))||'Не определено',searchable=[typeNames[value.type],display(value.os),display(value.browser)].filter(Boolean).join(' ').toLocaleLowerCase('ru');if(!searchable.includes(deviceQuery.value.trim().toLocaleLowerCase('ru')))continue;const count=safeCount(value.count);if(!count)continue;groups.set(name,(groups.get(name)||0)+count);total+=count;
    }
    deviceLimit=Math.min(deviceLimit,Math.max(pageSize,Math.ceil(groups.size/pageSize)*pageSize));
    deviceList.replaceChildren();if(groups.size){const {table,body}=makeTable('Устройства посетителей',[[group.selectedOptions[0].textContent],['Открытий','statistics-number'],['Доля','statistics-number']]);for(const [name,count]of [...groups].sort((a,b)=>b[1]-a[1]).slice(deviceLimit-pageSize,deviceLimit))appendRow(body,[[titleButton(name)],[number(count),'statistics-number'],[`${(count/total*100).toLocaleString('ru-RU',{maximumFractionDigits:1})} %`,'statistics-number']]);deviceList.append(table,listFooter(deviceLimit/pageSize,groups.size,page=>{deviceLimit=page*pageSize;renderDevices();options.onStateChange?.(getState(),{push:true});}));}
    deviceEmpty.hidden=groups.size>0;deviceEmpty.textContent=!range.start||!range.end?'Выберите корректный период сверху.':deviceRows.length?'По выбранным условиям устройств нет.':'Данных об устройствах за этот период пока нет.';
  }
  return {element:root,searchElement:search,devicesElement:devices,getState,setState,setActive(value){active=value;render();},updateRange(value,{keepPage=false}={}){if(!keepPage&&(value.start!==range.start||value.end!==range.end))searchLimit=deviceLimit=pageSize;range=value;render();},mount(){const first=mountSelects(search),second=mountSelects(devices);cleanup=()=>{first();second();};setState(options.state);},destroy(){cleanup?.();}};
}
