import {mountSelects} from './ui.js?v=20261204-chart4';
const el=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls||'';if(text)node.textContent=text;return node;};
const number=value=>value.toLocaleString('ru-RU');
const typeNames={desktop:'Компьютер',mobile:'Телефон',tablet:'Планшет',other:'Не определено'};
const display=value=>value==='Other'?'Не определено':value==='Yandex'?'Яндекс Браузер':value;
const select=(caption,values,controls,change)=>{
  const label=el('label','analytics-chart-field',caption),input=el('select');input.setAttribute('aria-label',caption);
  for(const [value,title]of values){const option=el('option','',title);option.value=value;input.append(option);}
  input.addEventListener('change',change);label.append(input);controls.append(label);return input;
};
export function createSiteReports(data,today){
  let range={start:today,end:today},onlyEmpty=false,cleanup=null;
  const root=el('div','site-analytics-reports');
  const search=el('section','analytics-interactions'),searchTitle=el('h2','publication-title','Поиск на сайте'),period=el('p','analytics-note');
  const controls=el('div','analytics-chart-controls'),query=el('input','select-trigger');query.type='search';query.placeholder='Найти запрос';query.setAttribute('aria-label','Найти поисковый запрос');
  const queryLabel=el('label','analytics-chart-field','Запрос');queryLabel.append(query);controls.append(queryLabel);query.addEventListener('input',render);
  const order=select('Сортировка',[['count','Чаще ищут'],['empty','Больше пустых выдач']],controls,render);
  const emptyToggle=el('button','secondary action-button','Без результатов');emptyToggle.type='button';emptyToggle.setAttribute('aria-pressed','false');emptyToggle.addEventListener('click',()=>{onlyEmpty=!onlyEmpty;emptyToggle.setAttribute('aria-pressed',String(onlyEmpty));render();});controls.append(emptyToggle);
  const searchList=el('div','site-report-list'),searchEmpty=el('p','analytics-empty');search.append(searchTitle,period,controls,searchList,searchEmpty);
  const devices=el('section','analytics-interactions'),deviceTitle=el('h2','publication-title','Устройства'),deviceNote=el('p','analytics-note','Показаны открытия страниц, а не число посетителей. Система определяется по данным браузера.');
  const deviceControls=el('div','analytics-chart-controls');
  const allRows=Object.values(data.devices||{}).flatMap(rows=>Object.values(rows));
  const type=select('Тип устройства',[['all','Все устройства'],...Object.entries(typeNames).filter(([id])=>allRows.some(row=>row.type===id))],deviceControls,render);
  const os=select('Система',[['all','Все системы'],...[...new Set(allRows.map(row=>row.os))].sort().map(value=>[value,display(value)])],deviceControls,render);
  const browser=select('Браузер',[['all','Все браузеры'],...[...new Set(allRows.map(row=>row.browser))].sort().map(value=>[value,display(value)])],deviceControls,render);
  const group=select('Показать',[['os','По системам'],['type','По типам устройств'],['browser','По браузерам']],deviceControls,render);
  const deviceList=el('div','site-report-list'),deviceEmpty=el('p','analytics-empty');devices.append(deviceTitle,deviceNote,deviceControls,deviceList,deviceEmpty);root.append(search,devices);
  function row(list,values,heading=false,warning=false){const node=el('div',`site-report-row${heading?' site-report-heading':''}`);values.forEach((value,index)=>node.append(el(index?'strong':'span',warning&&index===2?'site-report-warning':'',String(value))));list.append(node);}
  function render(){
    period.textContent=range.start&&range.end?`${range.start.split('-').reverse().join('.')} — ${range.end.split('-').reverse().join('.')} · период выбран на графике`:'Выберите корректный период на графике.';
    const queries=new Map();
    for(const [date,rows]of Object.entries(data.searches||{}))if(date>=range.start&&date<=range.end)for(const value of Object.values(rows)){
      const current=queries.get(value.query)||{query:value.query,count:0,empty:0};current.count+=value.count;current.empty+=value.empty;queries.set(value.query,current);
    }
    const term=query.value.trim().toLocaleLowerCase('ru-RU');
    const found=[...queries.values()].filter(row=>(!onlyEmpty||row.empty>0)&&row.query.includes(term)).sort((a,b)=>b[order.value]-a[order.value]||a.query.localeCompare(b.query,'ru'));
    searchList.replaceChildren();if(found.length)row(searchList,['Запрос','Поисков','Без результатов'],true);
    for(const value of found)row(searchList,[value.query,number(value.count),number(value.empty)],false,value.empty>0);
    searchEmpty.hidden=found.length>0;searchEmpty.textContent=queries.size?'По выбранным условиям запросов нет.':'За этот период поисков пока нет. Данные появятся после использования поиска на сайте.';
    const groups=new Map();let total=0;
    for(const [date,rows]of Object.entries(data.devices||{}))if(date>=range.start&&date<=range.end)for(const value of Object.values(rows)){
      if((type.value!=='all'&&value.type!==type.value)||(os.value!=='all'&&value.os!==os.value)||(browser.value!=='all'&&value.browser!==browser.value))continue;
      const name=group.value==='type'?typeNames[value.type]:display(value[group.value]);groups.set(name,(groups.get(name)||0)+value.count);total+=value.count;
    }
    deviceList.replaceChildren();if(groups.size)row(deviceList,[group.selectedOptions[0].textContent,'Открытий','Доля'],true);
    for(const [name,count]of [...groups].sort((a,b)=>b[1]-a[1]))row(deviceList,[name,number(count),`${(count/total*100).toLocaleString('ru-RU',{maximumFractionDigits:1})} %`]);
    deviceEmpty.hidden=groups.size>0;deviceEmpty.textContent='За этот период и по выбранным условиям данных об устройствах пока нет.';
  }
  return {element:root,updateRange(value){range=value;render();},mount(){cleanup=mountSelects(root);render();},destroy(){cleanup?.();}};
}
