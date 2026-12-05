import {mountSelects,syncSelects} from './ui.js?v=20261205-performance1';
import {titleButton,makeTable,appendRow,listFooter,pageSize,safeCount} from './statistics-utils.js?v=20261204-review2';
import {createStatisticsPie} from './statistics-pie.js?v=20261205-pies1';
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
  let range={start:today,end:today},cleanup=null,active=options.active===undefined?'all':options.active,deviceLimit=pageSize,cachedKey='',deviceRows=[];
  const root=el('div','site-analytics-reports');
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
  const deviceList=el('div','site-report-list'),deviceEmpty=el('p','analytics-empty'),deviceDiagram=el('div','statistics-device-diagram');devices.append(deviceTitle,deviceNote,deviceControls,advanced,deviceList,deviceEmpty,deviceDiagram);root.append(devices);
  function change(event){deviceLimit=pageSize;render();options.onStateChange?.(getState(),{push:event?.type!=='input'});}
  function getState(){return {type:type.value,os:os.value,browser:browser.value,group:group.value,deviceQuery:deviceQuery.value,devicePage:deviceLimit/pageSize};}
  function setState(value={}){deviceQuery.value=typeof value.deviceQuery==='string'?value.deviceQuery:'';for(const [name,input]of Object.entries({type,os,browser,group})){const chosen=value[name];input.value=[...input.options].some(option=>option.value===chosen)?chosen:input.options[0].value;}deviceLimit=(Number.isInteger(value.devicePage)&&value.devicePage>0?value.devicePage:1)*pageSize;syncSelects();render();}
  function render(){
    const nextKey=`${range.start}|${range.end}`;
    if(nextKey!==cachedKey){cachedKey=nextKey;deviceRows=[];
      for(const [date,rows]of Object.entries(data.devices||{}))if(date>=range.start&&date<=range.end)deviceRows.push(...Object.values(rows));
    }
    if(active==='devices'||active==='all')renderDevices();
  }
  function renderDevices(){
    const groups=new Map(),types=new Map();let total=0;
    deviceControls.hidden=!deviceRows.length;advanced.hidden=!deviceRows.length;deviceNote.hidden=!deviceRows.length;
    for(const value of deviceRows){
      if((type.value!=='all'&&value.type!==type.value)||(os.value!=='all'&&value.os!==os.value)||(browser.value!=='all'&&value.browser!==browser.value))continue;
      const name=(group.value==='type'?typeNames[value.type]:display(value[group.value]))||'Не определено',searchable=[typeNames[value.type],display(value.os),display(value.browser)].filter(Boolean).join(' ').toLocaleLowerCase('ru');if(!searchable.includes(deviceQuery.value.trim().toLocaleLowerCase('ru')))continue;const count=safeCount(value.count);if(!count)continue;groups.set(name,(groups.get(name)||0)+count);total+=count;
      const typeName=typeNames[value.type]||'Не определено';types.set(typeName,(types.get(typeName)||0)+count);
    }
    deviceLimit=Math.min(deviceLimit,Math.max(pageSize,Math.ceil(groups.size/pageSize)*pageSize));
    deviceList.replaceChildren();if(groups.size){const {table,body}=makeTable('Устройства посетителей',[[group.selectedOptions[0].textContent],['Открытий','statistics-number'],['Доля','statistics-number']]);for(const [name,count]of [...groups].sort((a,b)=>b[1]-a[1]).slice(deviceLimit-pageSize,deviceLimit))appendRow(body,[[titleButton(name)],[number(count),'statistics-number'],[`${(count/total*100).toLocaleString('ru-RU',{maximumFractionDigits:1})} %`,'statistics-number']]);deviceList.append(table,listFooter(deviceLimit/pageSize,groups.size,page=>{deviceLimit=page*pageSize;renderDevices();options.onStateChange?.(getState(),{push:true});}));}
    deviceEmpty.hidden=groups.size>0;deviceEmpty.textContent=!range.start||!range.end?'Выберите корректный период сверху.':deviceRows.length?'По выбранным условиям устройств нет.':'Данных об устройствах за этот период пока нет.';
    deviceDiagram.replaceChildren();if(total)deviceDiagram.append(createStatisticsPie({title:'Доли типов устройств',rows:Object.values(typeNames).map(label=>({label,value:types.get(label)||0})),note:'Распределение открытий страниц за выбранный период с учётом фильтров.',totalLabel:'Открытий страниц'}));
  }
  return {element:root,devicesElement:devices,getState,setState,setActive(value){active=value;render();},updateRange(value,{keepPage=false}={}){if(!keepPage&&(value.start!==range.start||value.end!==range.end))deviceLimit=pageSize;range=value;render();},mount(){cleanup=mountSelects(devices);setState(options.state);},destroy(){cleanup?.();}};
}
