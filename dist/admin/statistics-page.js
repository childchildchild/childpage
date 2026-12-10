import {createAnalyticsChart} from './analytics-chart.js?v=20261210-new-year-category';
import {createSiteReports} from './site-analytics-reports.js?v=20261206-report-fill';
import {analyticsMetrics,summarizeMaterials} from './analytics-summary.js?v=20261204-common-period1';
import {comparisonText,readChartSettings} from './analytics-chart-details.js?v=20261210-new-year-category';
import {collectAnswers} from './statistics-answers.js?v=20261204-review1';
import {element as el,formatCount,makeTable,appendRow,listFooter,pageSize,titleButton} from './statistics-utils.js?v=20261204-review2';
import {readStatisticsState,saveStatisticsState,cleanStatisticsState} from './statistics-state.js?v=20261204-review9';
import {mountSelects} from './ui.js?v=20261205-performance1';
import {answerPieData,createStatisticsPie} from './statistics-pie.js?v=20261205-pies1';
const labels={views:'Просмотры',videoStarts:'Запуски видео',storyClicks:'Переходы из сторис'};
const descriptions={views:'Сколько раз открывали страницы материалов. Повторные открытия тоже учитываются.',videoStarts:'Сколько раз начинали смотреть видео. Это не число досмотров.',storyClicks:'Сколько раз переходили по ссылке из сторис к связанному материалу.'};
const typeNames={article:'Статья',story:'Сторис',video:'Видео',cartoon:'Мультфильм',playlist:'Плейлист',audio:'Аудио',game:'Игра'};
const today=()=>new Date(Date.now()+10800000).toISOString().slice(0,10);
const shift=(value,offset)=>{const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+offset);return date.toISOString().slice(0,10);};
const button=(text,action,cls='secondary action-button')=>{const node=el('button',cls,text);node.type='button';node.addEventListener('click',action);return node;};
let serial=0;
export function createStatisticsPage({request,getContent,openEditor}){
  const openAnswerCharts=new Set();
  const root=el('div','statistics-page'),header=el('div','statistics-header'),filters=el('div','statistics-controls-host'),refreshButton=button('Обновить',()=>refresh()),exportButton=button('Скачать статистику',()=>exportStatistics()),actions=el('div','statistics-actions');exportButton.disabled=true;
  const status=el('p','sr-only'),error=el('div','statistics-error');status.setAttribute('role','status');error.setAttribute('role','alert');error.hidden=true;
  const retry=button('Повторить',()=>refresh()),errorText=el('p');error.append(errorText,retry);actions.append(exportButton,refreshButton);header.append(filters,actions);
  const tabs=el('div','stats statistics-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Разделы статистики');
  const panels={},tabButtons={},loadingNotes={},uid=`statistics-${++serial}`;
  for(const [id,title]of [['overview','Обзор'],['materials','Материалы'],['devices','Устройства'],['answers','Ответы']]){
    const control=button(title,()=>activate(id),'');control.id=`${uid}-tab-${id}`;control.setAttribute('role','tab');control.setAttribute('aria-controls',`${uid}-panel-${id}`);control.dataset.tab=id;tabButtons[id]=control;tabs.append(control);
    const panel=el('section','statistics-panel');panel.id=`${uid}-panel-${id}`;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',control.id);panel.hidden=true;panels[id]=panel;const note=el('p','analytics-note','Загружаю данные раздела…');note.setAttribute('role','status');loadingNotes[id]=note;panel.append(note);
  }
  tabs.addEventListener('keydown',event=>{const index=Object.values(tabButtons).indexOf(event.target);if(index<0)return;const keys=Object.keys(tabButtons);let target;if(event.key==='ArrowRight')target=(index+1)%keys.length;if(event.key==='ArrowLeft')target=(index+keys.length-1)%keys.length;if(event.key==='Home')target=0;if(event.key==='End')target=keys.length-1;if(target!==undefined){event.preventDefault();activate(keys[target]);tabButtons[keys[target]].focus();}});
  root.append(header,status,error,tabs,...Object.values(panels));
  const routeSnapshot=new URLSearchParams(location.search).get('admin-view')==='analytics'&&history.state?.statistics?.version===2?history.state.statistics:null;
  let state=routeSnapshot?cleanStatisticsState(routeSnapshot.page):readStatisticsState(),pendingChartState=routeSnapshot?.chart,chart=null,reports=null,data=null,items=[],signature='',loading=null,disposed=false,initialized=false,restoring=false,widgetCleanup=null,lastRangeKey='',metric='views',selected=summarizeMaterials({},null),materialLimit=state.materialPage*pageSize,answerLimit=state.answerPage*pageSize,answers=[],selectionDirty=true;
  const summary=el('div','analytics-summary');
  let exportRange=null,exporting=false,demonstration=false;
  function updateExport(){exportButton.disabled=!data||!selected.valid||Boolean(loading)||exporting;}
  async function exportStatistics(){
    if(exportButton.disabled)return;exporting=true;updateExport();exportButton.textContent='Формирую Excel…';exportButton.setAttribute('aria-busy','true');error.hidden=true;
    try{
      // Take one consistent snapshot; search data is deliberately excluded.
      const snapshot=structuredClone({data:{days:data.days||{},devices:data.devices||{}},items,range:exportRange,settings:chart.getSettings(),demonstration,createdAt:new Date().toISOString()});
      await new Promise(resolve=>setTimeout(resolve,0));const {downloadStatistics}=await import('./statistics-export.js?v=20261210-new-year-category');if(disposed)return;await downloadStatistics(snapshot);
    }catch(failure){if(!disposed){errorText.textContent='Не удалось сформировать Excel. Попробуйте скачать статистику ещё раз.';error.hidden=false;}}
    finally{exporting=false;if(!disposed){exportButton.textContent='Скачать статистику';exportButton.removeAttribute('aria-busy');updateExport();}}
  }
  const metricIcons={views:'eye',videoStarts:'play-circle',storyClicks:'arrow-square-out'};
  const metricCards={};for(const key of analyticsMetrics){const card=button('',()=>chart?.setMetric(key),'analytics-metric');card.dataset.metric=key;card.title=descriptions[key];const label=el('span','statistics-metric-label'),icon=el('i',`ph-bold ph-${metricIcons[key]}`);icon.setAttribute('aria-hidden','true');label.append(icon,document.createTextNode(labels[key]));card.append(label,el('strong','','—'),el('small','statistics-comparison',''));summary.append(card);metricCards[key]=card;}
  const materialsTitle=el('h2','publication-title','Материалы'),materialControls=el('div','analytics-chart-controls statistics-material-controls'),materialQuery=el('input','select-trigger');materialQuery.type='search';materialQuery.id='statistics-material-query';materialQuery.setAttribute('aria-label','Поиск материала');materialQuery.placeholder='Найти материал';materialQuery.value=state.query;
  const sort=el('select');sort.dataset.uiState='statistics';sort.setAttribute('aria-label','Сортировка материалов');for(const [value,title]of [['count','Сначала популярные'],['name','По названию']]){const option=el('option','',title);option.value=value;sort.append(option);}sort.value=state.sort;
  const queryLabel=el('label','analytics-chart-field','Материал'),sortLabel=el('label','analytics-chart-field','Сортировка');queryLabel.append(materialQuery);sortLabel.append(sort);materialControls.append(queryLabel,sortLabel);
  const materialList=el('div','statistics-list'),materialEmpty=el('p','analytics-empty');materialEmpty.hidden=true;materialEmpty.setAttribute('role','status');panels.materials.append(materialsTitle,materialControls,materialList,materialEmpty);
  materialQuery.addEventListener('input',()=>{state.query=materialQuery.value;materialLimit=pageSize;state.materialPage=1;renderMaterials();remember(false);});sort.addEventListener('change',()=>{state.sort=sort.value;materialLimit=pageSize;state.materialPage=1;renderMaterials();remember();});
  materialQuery.maxLength=160;
  const answerTitle=el('h2','publication-title','Опросы и викторины'),answerHelp=el('p','analytics-note','Ответы за выбранный период.'),answerControls=el('div','analytics-chart-controls'),answerQuery=el('input','select-trigger'),answerSort=el('select');answerQuery.type='search';answerQuery.id='statistics-answer-query';answerQuery.placeholder='Найти вопрос или материал';answerQuery.setAttribute('aria-label','Поиск вопроса или материала');answerQuery.value=state.answerQuery;answerSort.dataset.uiState='statistics';answerSort.setAttribute('aria-label','Сортировка ответов');for(const [value,title]of [['count','Больше ответов'],['name','По вопросу']]){const option=el('option','',title);option.value=value;answerSort.append(option);}answerSort.value=state.answerSort;
  const answerQueryLabel=el('label','analytics-chart-field','Вопрос или материал'),answerSortLabel=el('label','analytics-chart-field','Сортировка');answerQueryLabel.append(answerQuery);answerSortLabel.append(answerSort);answerControls.append(answerQueryLabel,answerSortLabel);
  const answerList=el('div','interaction-stat-list'),answerEmpty=el('p','analytics-empty');answerEmpty.hidden=true;answerEmpty.setAttribute('role','status');panels.answers.append(answerTitle,answerHelp,answerControls,answerList,answerEmpty);
  answerQuery.addEventListener('input',()=>{state.answerQuery=answerQuery.value;answerLimit=pageSize;state.answerPage=1;renderAnswers();remember(false);});answerSort.addEventListener('change',()=>{state.answerSort=answerSort.value;answerLimit=pageSize;state.answerPage=1;renderAnswers();remember();});
  answerQuery.maxLength=160;
  function remember(push=true){
    saveStatisticsState(state);if(restoring||disposed||!initialized)return;
    const next={...(history.state||{}),statistics:{version:2,page:state,chart:chart?.getSettings()}};const url=new URL(location.href);url.searchParams.set('admin-view','analytics');
    if(push&&JSON.stringify(history.state?.statistics)===JSON.stringify(next.statistics))return;
    const method=push?'pushState':'replaceState';history[method](next,'',url);
  }
  function activate(id,save=true){
    state.tab=panels[id]?id:'overview';for(const [name,panel]of Object.entries(panels)){panel.hidden=name!==state.tab;tabButtons[name].setAttribute('aria-selected',String(name===state.tab));tabButtons[name].setAttribute('aria-pressed',String(name===state.tab));tabButtons[name].tabIndex=name===state.tab?0:-1;}
    reports?.setActive(state.tab);if(reports)state.reports=reports.getState();if(state.tab==='materials')renderMaterials();if(state.tab==='answers')renderAnswers();if(save)remember();
  }
  function onSelection(next){
    exportRange={...next.range};
    const key=`${next.range.start}|${next.range.end}`;const rangeChanged=key!==lastRangeKey,metricChanged=metric!==next.metric;metric=next.metric;
    if(metricChanged&&initialized&&!restoring){materialLimit=pageSize;state.materialPage=1;}
    if(rangeChanged||selectionDirty){selected=summarizeMaterials(data,next.range);answers=collectAnswers(selected.days,items);if(initialized&&rangeChanged&&!restoring){materialLimit=answerLimit=pageSize;state.materialPage=state.answerPage=1;}lastRangeKey=key;selectionDirty=false;reports.updateRange(next.range,{keepPage:!initialized||restoring});state.reports=reports.getState();}
    const duration=selected.valid?Math.round((new Date(`${next.range.end}T00:00:00Z`)-new Date(`${next.range.start}T00:00:00Z`))/86400000)+1:0;
    const previousRange=selected.valid?{start:shift(next.range.start,-duration),end:shift(next.range.start,-1)}:null;
    const first=Object.keys(data.days||{}).sort()[0],previousAvailable=Boolean(previousRange&&first&&previousRange.start>=first),previous=next.settings.compare&&previousAvailable?summarizeMaterials(data,previousRange):null;
    for(const key of analyticsMetrics){const card=metricCards[key];card.setAttribute('aria-pressed',String(key===metric));card.querySelector('strong').textContent=selected.valid?formatCount(selected.totals[key]):'—';const change=card.querySelector('small');change.hidden=!next.settings.compare;change.textContent=next.settings.compare?`${comparisonText(selected.totals[key],previous?.totals[key]??null)}${previous?' к предыдущему периоду':''}`:'';}
    if(state.tab==='materials')renderMaterials();if(state.tab==='answers')renderAnswers();updateExport();remember();
  }
  function renderMaterials(){
    if(!data)return;const query=state.query.trim().toLocaleLowerCase('ru'),map=new Map(items.map(item=>[item.id,item]));
    materialControls.hidden=![...selected.counts].some(([id,counts])=>map.has(id)&&counts[metric]>0);
    const rows=[...selected.counts].map(([id,counts])=>({id,item:map.get(id),value:counts[metric]})).filter(row=>row.item&&row.value>0&&row.item.title.toLocaleLowerCase('ru').includes(query)).sort((a,b)=>state.sort==='name'?a.item.title.localeCompare(b.item.title,'ru'):b.value-a.value||a.item.title.localeCompare(b.item.title,'ru'));
    materialLimit=Math.min(materialLimit,Math.max(pageSize,Math.ceil(rows.length/pageSize)*pageSize));state.materialPage=materialLimit/pageSize;
    materialList.replaceChildren();if(rows.length){const heading=el('div','statistics-material-heading');heading.append(el('span','','Материал'),el('span','',labels[metric]));materialList.append(heading);for(const row of rows.slice(materialLimit-pageSize,materialLimit)){
      const title=row.item.title;
      const copy=el('span','analytics-entry-copy');copy.append(el('strong','',title),el('small','',`${typeNames[row.item.type]||'Материал'}${row.item.status==='trashed'?' · в корзине':row.item.status!=='published'?' · снят с публикации':''}`));
      const entry=el('button','analytics-entry statistics-material-entry');entry.type='button';entry.addEventListener('click',()=>openEditor(row.id));entry.setAttribute('aria-label',`${title}, ${formatCount(row.value)} ${labels[metric]}. Открыть материал`);
      entry.append(copy,el('strong','analytics-entry-value',formatCount(row.value)),el('i','ph-bold ph-caret-right'));
      materialList.append(entry);
    }materialList.append(listFooter(state.materialPage,rows.length,page=>{materialLimit=page*pageSize;renderMaterials();remember();}));}
    materialEmpty.hidden=rows.length>0;materialEmpty.textContent=!selected.valid?'Выберите корректный период сверху.':query?'Материалов по этому запросу нет. Попробуйте другое название.':'За выбранный период нет доступных материалов с этим показателем.';
  }
  function renderAnswers(){
    if(!data)return;const query=state.answerQuery.trim().toLocaleLowerCase('ru'),rows=answers.filter(entry=>entry.item&&`${entry.question} ${entry.title}`.toLocaleLowerCase('ru').includes(query)).sort((a,b)=>state.answerSort==='name'?a.question.localeCompare(b.question,'ru'):b.total-a.total||a.question.localeCompare(b.question,'ru'));
    answerControls.hidden=!answers.some(entry=>entry.item);answerHelp.hidden=answerControls.hidden;
    const open=new Set([...answerList.querySelectorAll('details[open]')].map(node=>node.dataset.answer));answerList.replaceChildren();
    answerLimit=Math.min(answerLimit,Math.max(pageSize,Math.ceil(rows.length/pageSize)*pageSize));state.answerPage=answerLimit/pageSize;
    for(const entry of rows.slice(answerLimit-pageSize,answerLimit)){
      const card=el('details','interaction-stat-card');card.dataset.answer=entry.key;card.open=open.has(entry.key);const head=el('summary'),copy=el('span','interaction-stat-heading'),question=el('strong','statistics-answer-title',entry.question);question.title=entry.question;const name=el('small','statistics-answer-title',entry.title);name.title=entry.title;
      copy.append(el('small','',entry.block?.type==='quiz'?'Мини-викторина':entry.block?'Опрос':'Удалённый опрос или викторина'),question,name);head.append(copy,el('span','interaction-stat-total',`Ответов: ${formatCount(entry.total)}`),el('i','ph-bold ph-caret-down'));
      const body=el('div','interaction-stat-body');if(!entry.block)body.append(el('p','analytics-note','Вопрос удалён. Число ответов сохранилось, но восстановить прежние названия вариантов нельзя.'));
      else {const options=[...entry.block.options],known=new Set(options.map(option=>option.id)),deletedVotes=Object.entries(entry.options).filter(([id])=>!known.has(id)).reduce((sum,[,value])=>sum+value,0);if(deletedVotes)options.push({text:'Удалённые варианты ответа',votes:deletedVotes});for(const option of options){const votes=option.votes??entry.options[option.id]??0,percent=entry.total?Math.min(100,votes/entry.total*100):0,row=el('div','interaction-stat-option'),track=el('span','interaction-stat-track'),fill=el('span');fill.style.width=`${percent}%`;track.append(fill);track.setAttribute('role','progressbar');track.setAttribute('aria-label',option.text);track.setAttribute('aria-valuenow',String(Math.round(percent)));track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');row.append(titleButton(option.text),el('strong','',`${formatCount(votes)} · ${percent.toLocaleString('ru-RU',{maximumFractionDigits:1})} %`),track);body.append(row);}}
      if(entry.block?.type==='quiz')body.append(el('p','interaction-stat-accuracy',`Правильных ответов: ${Math.min(100,entry.correct/entry.total*100).toLocaleString('ru-RU',{maximumFractionDigits:1})} %`));
      const diagram=el('div','statistics-answer-diagram');diagram.id=`statistics-answer-pie-${++serial}`;diagram.hidden=!openAnswerCharts.has(entry.key);
      const diagramButton=button(diagram.hidden?'Показать диаграмму':'Скрыть диаграмму',()=>{
        diagram.hidden=!diagram.hidden;diagramButton.lastChild.textContent=diagram.hidden?'Показать диаграмму':'Скрыть диаграмму';diagramButton.setAttribute('aria-expanded',String(!diagram.hidden));
        if(diagram.hidden)openAnswerCharts.delete(entry.key);else{openAnswerCharts.add(entry.key);if(!diagram.childElementCount)renderDiagram();}
      });
      diagramButton.prepend(el('i','ph-bold ph-chart-pie-slice'));diagramButton.firstChild.setAttribute('aria-hidden','true');diagramButton.setAttribute('aria-expanded',String(!diagram.hidden));diagramButton.setAttribute('aria-controls',diagram.id);
      function renderDiagram(){diagram.replaceChildren(createStatisticsPie({title:'Распределение ответов',rows:answerPieData(entry),note:'Доля каждого варианта за выбранный период.',totalLabel:'Ответов'}));}
      if(!diagram.hidden)renderDiagram();body.append(diagramButton,diagram);
      if(entry.item)body.append(button('Открыть материал',()=>openEditor(entry.materialId)));card.append(head,body);answerList.append(card);
    }
    if(rows.length)answerList.append(listFooter(state.answerPage,rows.length,page=>{answerLimit=page*pageSize;renderAnswers();remember();}));answerEmpty.hidden=rows.length>0;answerEmpty.textContent=!selected.valid?'Выберите корректный период сверху.':query?'Вопросов по этому запросу нет.':'За выбранный период нет доступных опросов и викторин с ответами.';
  }
  function build(nextData){
    const previousKey=lastRangeKey,previousMaterialLimit=materialLimit,previousAnswerLimit=answerLimit;chart?.destroy();reports?.destroy();widgetCleanup?.();data=nextData;items=getContent().items;selectionDirty=true;lastRangeKey='';initialized=false;
    for(const note of Object.values(loadingNotes))note.remove();
    const clock=today(),settings={metric:'views',period:'30',group:'day',view:'bar',start:shift(clock,-29),end:clock,...readChartSettings()};
    reports=createSiteReports(data,clock,{state:state.reports,active:null,onStateChange:(value,meta)=>{state.reports=value;remember(meta.push);}});
    chart=createAnalyticsChart(data,settings,clock,items,{externalControls:true,onSelectionChange:onSelection});
    filters.replaceChildren(chart.filters);
    const metricField=chart.filters.querySelector('[data-chart-setting=metric]')?.closest('label');
    if(metricField)materialControls.prepend(metricField);
    panels.overview.replaceChildren(summary,chart.element);panels.devices.replaceChildren(reports.devicesElement);
    const first=mountSelects(materialControls),second=mountSelects(answerControls);widgetCleanup=()=>{first();second();};reports.mount();chart.mount();if(pendingChartState){restoring=true;chart.setSettings(pendingChartState);pendingChartState=null;restoring=false;}if(lastRangeKey===previousKey){materialLimit=previousMaterialLimit;answerLimit=previousAnswerLimit;}activate(state.tab,false);initialized=true;remember(false);
  }
  async function refresh(){
    if(disposed||loading)return loading;refreshButton.disabled=true;exportButton.disabled=true;refreshButton.textContent='Обновляю…';root.setAttribute('aria-busy','true');status.textContent=data?'Обновляю данные. Предыдущий результат остаётся доступен.':'Загружаю статистику…';error.hidden=true;retry.disabled=true;
    loading=(async()=>{try{
      let demo=false;const result=await request('analytics').catch(error=>{if(!error.message.includes('недоступна в локальном предпросмотре'))throw error;demo=true;return demoData(getContent().items,today());});if(disposed)return;
      const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
      if(!object(result)||['days','devices'].some(field=>result[field]!==undefined&&(!object(result[field])||Object.values(result[field]).some(rows=>!object(rows)||Object.values(rows).some(value=>!object(value))))))throw new Error('Invalid statistics response');
      const nextSignature=JSON.stringify([today(),result,getContent().items.map(item=>[item.id,item.title,item.status,item.type,item.category,item.ages,item.bodyBlocks?.filter(block=>['poll','quiz'].includes(block.type))])]);
      demo=demo||result.demonstration===true;demonstration=demo;if(nextSignature!==signature){build(result);signature=nextSignature;}
      const time=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'}).format(new Date());status.className=demo?'analytics-note':'sr-only';status.textContent=demo?'Демонстрационный режим: показаны вымышленные значения для проверки интерфейса.':`Обновлено в ${time} · Москва`;
    }catch(failure){if(disposed)return;status.className='analytics-note';status.textContent=data?'Показан предыдущий результат.':'Статистика пока не загружена.';if(!data)for(const note of Object.values(loadingNotes))note.textContent='Данные недоступны. Нажмите «Повторить».';errorText.textContent=failure.status===401?'Сеанс закончился. Войдите в админку снова.':'Не удалось обновить статистику. Проверьте соединение и попробуйте ещё раз.';error.hidden=false;
    }finally{loading=null;if(!disposed){refreshButton.disabled=false;refreshButton.textContent='Обновить';retry.disabled=false;root.setAttribute('aria-busy','false');updateExport();}}})();return loading;
  }
  function restore(){
    if(disposed||new URLSearchParams(location.search).get('admin-view')!=='analytics')return;const snapshot=history.state?.statistics;if(snapshot?.version!==2)return;restoring=true;state=cleanStatisticsState(snapshot.page);materialLimit=state.materialPage*pageSize;answerLimit=state.answerPage*pageSize;materialQuery.value=state.query;sort.value=state.sort;answerQuery.value=state.answerQuery;answerSort.value=state.answerSort;reports?.setActive(null);reports?.setState(state.reports);if(snapshot.chart)chart?.setSettings(snapshot.chart);activate(state.tab,false);restoring=false;saveStatisticsState(state);
  }
  const refreshOnReturn=()=>{if(document.visibilityState==='visible'&&root.getClientRects().length)refresh();};
  return {element:root,mount(){window.addEventListener('popstate',restore);document.addEventListener('visibilitychange',refreshOnReturn);activate(state.tab,false);return refresh();},refresh,destroy(){disposed=true;chart?.destroy();reports?.destroy();widgetCleanup?.();window.removeEventListener('popstate',restore);document.removeEventListener('visibilitychange',refreshOnReturn);const url=new URL(location.href);if(url.searchParams.get('admin-view')==='analytics'){url.searchParams.delete('admin-view');history.replaceState(history.state,'',url);}}};
}
function demoData(items,clock){
  const days={},devices={};for(let index=0;index<90;index++){const date=shift(clock,index-89),counts={};items.forEach((item,offset)=>{const views=5+Math.round((1+Math.sin(index/6+offset))*12)+(index+offset)%9;counts[item.id]={views,videoStarts:['video','cartoon','playlist','story'].includes(item.type)?Math.floor(views/3):0,storyClicks:item.type==='story'&&item.linkedId?Math.floor(views/4):0};});days[date]=counts;devices[date]={a:{type:'mobile',os:'Android',browser:'Chrome',count:18+index%12},b:{type:'mobile',os:'iOS',browser:'Safari',count:12+index%8},c:{type:'tablet',os:'iPadOS',browser:'Safari',count:5+index%4},d:{type:'desktop',os:'Windows',browser:'Edge',count:9+index%6}};}return {days,devices};
}
